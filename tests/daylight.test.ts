import { describe, expect, it } from 'vitest'
import { skyAt, skyPoint, sunTimes } from '../src/domain/daylight'
import { greeting } from '../src/domain/greeting'

// GitHub testove pokreće u UTC-u, a ovdje se provjerava hrvatski sat.
process.env.TZ = 'Europe/Zagreb'

const at = (text: string) => new Date(text)
const clock = (time: number) => new Date(time).toTimeString().slice(0, 5)
const MINUTE = 60_000

describe('izlazak i zalazak', () => {
  it.each([
    ['zimski dan', '2027-12-21', '07:34', '16:14'],
    ['ljetni dan', '2027-06-21', '05:06', '20:50'],
    ['dan prije ljetnog vremena', '2027-03-27', '05:46', '18:17'],
    ['prvi dan ljetnog vremena', '2027-03-28', '06:44', '19:18'],
    ['dan prije zimskog vremena', '2027-10-30', '07:33', '17:46'],
    ['prvi dan zimskog vremena', '2027-10-31', '06:34', '16:45'],
  ])('%s', (_, date, rise, set) => {
    const times = sunTimes(at(`${date}T12:00`))
    const expected = [rise, set].map((time) => at(`${date}T${time}`).getTime())
    expect(Math.abs(times.rise - expected[0]), clock(times.rise)).toBeLessThanOrEqual(2 * MINUTE)
    expect(Math.abs(times.set - expected[1]), clock(times.set)).toBeLessThanOrEqual(2 * MINUTE)
  })
})

describe('nebo', () => {
  it.each(['2027-12-21', '2027-06-21'])('sunce pa mjesec istim lukom, %s', (date) => {
    const { rise, set } = sunTimes(at(`${date}T12:00`))
    const [before, sunrise, noon, sunset] = [rise - 1, rise, (rise + set) / 2, set].map((time) => skyAt(new Date(time)))
    expect(before.body).toBe('moon')
    expect(before.progress).toBeCloseTo(1, 4)
    expect(sunrise).toMatchObject({ body: 'sun', progress: 0, dawn: 1, day: 0 })
    expect(noon).toMatchObject({ body: 'sun', day: 1, stars: 0 })
    expect(noon.progress).toBeCloseTo(.5)
    expect(sunset).toMatchObject({ body: 'moon', progress: 0, dusk: 1, day: 0 })
    const midnight = skyAt(at(`${date}T00:20`))
    expect(midnight).toMatchObject({ body: 'moon', dawn: 0, dusk: 0, light: 0, stars: 1 })
    expect(Math.abs(midnight.progress - .5)).toBeLessThan(.1)
  })

  it('luk ide slijeva nadesno, a najviši je u sredini', () => {
    expect([0, .5, 1].map((p) => skyPoint(p))).toEqual([
      { x: 0, y: 100 }, { x: expect.closeTo(50), y: 0 }, { x: 100, y: expect.closeTo(100) },
    ])
    expect(skyPoint(.2).x).toBeLessThan(skyPoint(.3).x)
  })

  it('cijelu godinu nema skoka, ni u ponoć ni pri promjeni sata', () => {
    const jumps: string[] = []
    let last = skyAt(at('2026-12-31T12:00'))
    for (let time = at('2026-12-31T12:03').getTime(); time < at('2028-01-01T12:00').getTime(); time += 3 * MINUTE) {
      const sky = skyAt(new Date(time))
      const covered = sky.day > .97 && last.day > .97
      const far = (key: 'dawn' | 'dusk' | 'day' | 'light' | 'stars') => Math.abs(sky[key] - last[key]) > .1
      if (far('day') || far('light') || far('stars') || (!covered && (far('dawn') || far('dusk')))) jumps.push(new Date(time).toISOString())
      if (sky.body === last.body ? !(sky.progress > last.progress && sky.progress - last.progress < .01) : sky.progress > .01) jumps.push(`${new Date(time).toISOString()} ${sky.progress}`)
      last = sky
    }
    expect(jumps).toEqual([])
  })
})

describe('pozdrav', () => {
  it('ljeti večer počinje u 18, jer je zalazak kasnije', () => {
    expect(['04:59', '05:00', '09:59', '10:00', '17:59', '18:00'].map((time) => greeting(at(`2027-06-21T${time}`)))).toEqual([
      'Dobra večer', 'Dobro jutro', 'Dobro jutro', 'Dobar dan', 'Dobar dan', 'Dobra večer',
    ])
  })

  it('zimi počinje pola sata nakon zalaska', () => {
    const { set } = sunTimes(at('2027-12-21T12:00'))
    expect([29, 30].map((minutes) => greeting(new Date(set + minutes * MINUTE)))).toEqual(['Dobar dan', 'Dobra večer'])
    expect(greeting(at('2027-12-21T06:00'))).toBe('Dobro jutro')
  })

  it('s imenom', () => { expect(greeting(at('2027-01-14T08:00'), 'Ime')).toBe('Dobro jutro, Ime') })
})
