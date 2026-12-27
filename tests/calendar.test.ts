import { describe, expect, it } from 'vitest'
import type { PlannerEvent, Recurrence, Task } from '../src/data/types'
import { categoryLooks, itemsByDay, monthGrid, monthOfWeek, monthOfYear, weekOfMonth } from '../src/domain/calendar'
import { datesOfMonth, diffDays } from '../src/domain/dates'
import { eventError, type EventFields } from '../src/domain/events'
import { easter, holidayOn, holidaysOf } from '../src/domain/holidays'
import { hasOccurrence, lastBefore, movesSeries, nextAfter, occurrences } from '../src/domain/recurrence'
import { studyGroups, type StudyItem } from '../src/domain/study'

const event = (date: string, freq?: Recurrence['freq'], extra: Partial<PlannerEvent> & { until?: string } = {}): PlannerEvent => {
  const { until, ...rest } = extra
  return { id: 'e', title: 'e', date, categoryId: 'k', recurrence: freq && { freq, until }, excludedDates: [], updatedAt: 1, ...rest }
}
const starts = (e: PlannerEvent, from: string, to: string) => occurrences(e, from, to).map((o) => o.start)

describe('ponavljanja', () => {
  it('mjesečno na 31. pada na zadnji dan kraćeg mjeseca i vraća se na 31.', () => {
    expect(starts(event('2027-01-31', 'monthly'), '2027-01-01', '2027-06-30'))
      .toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30'])
    expect(starts(event('2027-01-31', 'monthly'), '2028-02-01', '2028-03-31')).toEqual(['2028-02-29', '2028-03-31'])
  })

  it('godišnje 29. 2. u neprijestupnoj godini pada na 28. 2.', () => {
    expect(starts(event('2024-02-29', 'yearly'), '2024-01-01', '2028-12-31'))
      .toEqual(['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'])
  })

  it('dnevno i tjedno, i dugo nakon početka, preko pomaka sata i ruba godine', () => {
    expect(starts(event('2020-01-01', 'daily'), '2027-03-27', '2027-03-29')).toEqual(['2027-03-27', '2027-03-28', '2027-03-29'])
    expect(starts(event('2026-12-17', 'weekly'), '2026-12-28', '2027-01-10')).toEqual(['2026-12-31', '2027-01-07'])
    expect(starts(event('2027-01-14', 'weekly'), '2026-01-01', '2027-01-20')).toEqual(['2027-01-14'])
  })

  it('"do datuma" je uključivo, a obrisani dani se preskaču', () => {
    const e = event('2027-01-05', 'weekly', { until: '2027-01-26', excludedDates: ['2027-01-12'] })
    expect(starts(e, '2027-01-01', '2027-12-31')).toEqual(['2027-01-05', '2027-01-19', '2027-01-26'])
  })

  it('višednevni događaj vidi se i kad je počeo prije raspona', () => {
    const e = event('2026-12-30', undefined, { endDate: '2027-01-02' })
    expect(occurrences(e, '2027-01-01', '2027-01-01')).toMatchObject([{ start: '2026-12-30', end: '2027-01-02' }])
    expect(starts(e, '2027-01-03', '2027-01-09')).toEqual([])
    const weekly = event('2027-01-08', 'weekly', { endDate: '2027-01-11', excludedDates: ['2027-01-15'] })
    expect(starts(weekly, '2027-01-11', '2027-01-25')).toEqual(['2027-01-08', '2027-01-22'])
    // 31. 1. i trajanje preko kraja mjeseca
    expect(occurrences(event('2027-01-31', 'monthly', { endDate: '2027-02-02' }), '2027-03-01', '2027-03-01'))
      .toMatchObject([{ start: '2027-02-28', end: '2027-03-02' }])
  })

  it('svaki raspon daje isto što i cijela godina', () => {
    for (const freq of ['daily', 'weekly', 'monthly', 'yearly'] as const) {
      const e = event('2025-08-31', freq, { endDate: freq === 'daily' ? undefined : '2025-09-02' })
      const year = occurrences(e, '2026-01-01', '2028-12-31')
      for (let i = 0; i < 36; i++) {
        const dates = datesOfMonth(`${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`)
        const [from, to] = [dates[0], dates.at(-1)!]
        expect(occurrences(e, from, to)).toEqual(year.filter((o) => o.start <= to && o.end >= from))
      }
    }
  })

  it('sljedeće i zadnje pojavljivanje, i kroz niz obrisanih', () => {
    const e = event('2027-01-04', 'weekly', { until: '2027-02-15', excludedDates: ['2027-01-18', '2027-01-25'] })
    expect(nextAfter(e, '2027-01-17')?.start).toBe('2027-02-01')
    expect(nextAfter(e, '2027-02-15')).toBeUndefined()
    expect(nextAfter(e, '2026-01-01')?.start).toBe('2027-01-04')
    expect(lastBefore(e, '2027-02-01')?.start).toBe('2027-01-11')
    expect(lastBefore(e, '2030-01-01')?.start).toBe('2027-02-15')
    expect(lastBefore(e, '2027-01-04')).toBeUndefined()
    // Događaj koji još traje nije prošao.
    expect(lastBefore(event('2027-01-10', undefined, { endDate: '2027-01-14' }), '2027-01-14')).toBeUndefined()
    expect(lastBefore(event('2020-02-29', 'yearly'), '2027-01-14')?.start).toBe('2026-02-28')
    expect(hasOccurrence(event('2027-01-04', 'weekly', { until: '2027-01-11', excludedDates: ['2027-01-04', '2027-01-11'] }))).toBe(false)
    expect(hasOccurrence(event('2027-01-04', 'weekly', { until: '2027-01-11', excludedDates: ['2027-01-04'] }))).toBe(true)
  })

  it('niz pomiču samo početak i učestalost', () => {
    const e = event('2027-01-05', 'weekly')
    expect(movesSeries(e, { ...e, recurrence: { freq: 'weekly', until: '2027-02-01' } })).toBe(false)
    expect(movesSeries(e, { ...e, date: '2027-01-06' })).toBe(true)
    expect(movesSeries(e, { ...e, recurrence: undefined })).toBe(true)
  })

  it('i na rubu četveroznamenkastih godina račun završava', () => {
    expect(starts(event('9999-12-30', 'daily'), '9999-12-27', '10000-01-02').length).toBeLessThan(20)
  })
})

describe('provjera unosa', () => {
  const fields = (extra: Partial<EventFields>): EventFields => ({ title: 'x', categoryId: 'k', date: '2027-01-14', ...extra })
  it.each<[string, Partial<EventFields>, RegExp | undefined]>([
    ['cijeli dan', {}, undefined],
    ['završetak prije početka', { endDate: '2027-01-13' }, /Završetak/],
    ['kraj prije početka istog dana', { startTime: '10:00', endTime: '10:00' }, /Kraj/],
    ['preko ponoći uz datum završetka', { startTime: '22:00', endTime: '02:00', endDate: '2027-01-15' }, undefined],
    ['niz kraći od razmaka', { endDate: '2027-01-20', recurrence: { freq: 'weekly' } }, undefined],
    ['niz dug kao razmak', { endDate: '2027-01-21', recurrence: { freq: 'weekly' } }, /ponavljanja/],
    ['dnevno i višednevno', { endDate: '2027-01-15', recurrence: { freq: 'daily' } }, /ponavljanja/],
    ['do datuma prije početka', { recurrence: { freq: 'daily', until: '2027-01-13' } }, /Ponavljanje/],
  ])('%s', (_, extra, message) => {
    const error = eventError(fields(extra))
    if (message) expect(error).toMatch(message)
    else expect(error).toBeUndefined()
  })
})

describe('blagdani', () => {
  it('za 2027. točno odgovaraju popisu', () => {
    expect([...holidaysOf('2027').keys()]).toEqual([
      '2027-01-01', '2027-01-06', '2027-03-28', '2027-03-29', '2027-05-01', '2027-05-27', '2027-05-30',
      '2027-06-22', '2027-08-05', '2027-08-15', '2027-11-01', '2027-11-18', '2027-12-25', '2027-12-26',
    ])
    expect(holidayOn('2027-03-28')?.name).toBe('Uskrs')
    expect(holidayOn('2027-05-27')?.name).toBe('Tijelovo')
    expect(holidayOn('2027-01-14')).toBeUndefined()
  })

  it('Uskrs i u drugim godinama', () => {
    expect([2000, 2019, 2024, 2025, 2026, 2028, 2038].map(easter))
      .toEqual(['2000-04-23', '2019-04-21', '2024-03-31', '2025-04-20', '2026-04-05', '2028-04-16', '2038-04-25'])
  })
})

const task = (id: string, date?: string, extra: Partial<Task> = {}): Task =>
  ({ id, title: id, categoryId: 'k', date, createdAt: 1, updatedAt: 1, ...extra })

describe('mjesec i godina', () => {
  it('stavke po danima: cjelodnevni, po vremenu, bez vremena, gotove', () => {
    const days = itemsByDay(
      [event('2027-01-13', undefined, { id: 'dugi', title: 'dugi', endDate: '2027-01-15' }), event('2027-01-14', 'weekly', { id: 'niz', title: 'niz', startTime: '09:00' })],
      [task('bez', '2027-01-14'), task('gotova', '2027-01-14', { doneDate: '2027-01-14', time: '07:00' }), task('u 8', '2027-01-14', { time: '08:00' }), task('bez datuma')],
      [], '2027-01-14', '2027-01-21',
    )
    expect(days.get('2027-01-14')!.map((i) => i.title)).toEqual(['dugi', 'u 8', 'niz', 'bez', 'gotova'])
    expect([...days.keys()].sort()).toEqual(['2027-01-14', '2027-01-15', '2027-01-21'])
  })

  it('putovanje se vidi kroz sve dane, i preko ruba godine, a dan ga prikazuje prvo', () => {
    const trip = { wishId: 'z', title: 'put', start: '2026-12-30', end: '2027-01-02', dates: '' }
    const at = (from: string, to: string) => itemsByDay([event('2027-01-01', undefined, { title: 'cijeli' })], [], [trip], from, to)
    expect([...at('2026-12-01', '2027-01-31').keys()]).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect([...at('2027-01-01', '2027-12-31').keys()]).toEqual(['2027-01-01', '2027-01-02'])
    expect(at('2027-01-03', '2027-01-31').size).toBe(0)
    const items = at('2027-01-01', '2027-01-01').get('2027-01-01')!
    expect(items.map((i) => i.title)).toEqual(['put', 'cijeli'])
    expect(items[0]).toMatchObject({ key: 'z', kind: 'trip' })
    expect(categoryLooks([]).get(items[0].categoryId)?.name).toBe('Putovanje')
  })

  it('mreža mjeseca počinje ponedjeljkom i prelazi rub godine', () => {
    const grid = monthGrid(datesOfMonth('2027-01'))
    expect([grid[0], grid.at(-1), grid.length]).toEqual(['2026-12-28', '2027-01-31', 35])
    expect(monthGrid(datesOfMonth('2027-08'))).toHaveLength(42)
    expect(monthGrid(datesOfMonth('2027-02'))).toHaveLength(28)
    expect(diffDays('2026-12-28', '2027-03-29')).toBe(91)
  })

  it('prekidač čuva razdoblje', () => {
    expect(weekOfMonth('2027-01', '2027-01-14')).toBe('2027-01-11')
    expect(weekOfMonth('2027-05', '2027-01-14')).toBe('2027-04-26')
    expect(monthOfWeek('2027-04-26', '2027-01-14', '2027-05')).toBe('2027-05')
    expect(monthOfWeek('2026-12-28', '2027-01-02')).toBe('2027-01')
    expect(monthOfWeek('2026-12-28', '2027-01-14')).toBe('2026-12')
    expect(monthOfYear('2027', '2027-01-14', '2027-08')).toBe('2027-08')
    expect(monthOfYear('2027', '2027-01-14', '2026-08')).toBe('2027-01')
    expect(monthOfYear('2028', '2027-01-14')).toBe('2028-01')
  })
})

describe('Faks', () => {
  const keys = (tasks: Task[], events: PlannerEvent[], today: string, isDone?: (t: Task) => boolean) =>
    Object.fromEntries(Object.entries(studyGroups(tasks, events, today, isDone))
      .map(([name, items]: [string, StudyItem[]]) => [name, items.map((i) => (i.occurrence ? `${i.occurrence.event.id} ${i.date!.slice(5)}` : i.key))]))
  const tasks = [
    task('jučer', '2027-01-13'), task('danas', '2027-01-14'), task('danas u 8', '2027-01-14', { time: '08:00' }),
    task('nedjelja', '2027-01-17'), task('ponedjeljak', '2027-01-18'), task('bez datuma'),
    task('gotova', '2027-01-20', { doneDate: '2027-01-12' }), task('gotova danas', undefined, { doneDate: '2027-01-14' }),
  ]

  it('četiri skupine i redoslijed u njima', () => {
    expect(keys(tasks, [event('2027-01-14', undefined, { id: 'cijeli' }), event('2027-01-13', undefined, { id: 'prošli' })], '2027-01-14')).toEqual({
      late: ['jučer'],
      week: ['cijeli 01-14', 'danas u 8', 'danas', 'nedjelja'],
      later: ['ponedjeljak', 'bez datuma'],
      done: ['gotova danas', 'prošli 01-13', 'gotova'],
    })
  })

  it('niz: svako u tjednu, samo sljedeće kasnije i samo zadnje prošlo', () => {
    const daily = event('2027-01-01', 'daily', { id: 'd', excludedDates: ['2027-01-15', '2027-01-18'] })
    expect(keys([], [daily], '2027-01-14')).toEqual({
      late: [], week: ['d 01-14', 'd 01-16', 'd 01-17'], later: ['d 01-19'], done: ['d 01-13'],
    })
  })

  it('ponedjeljak i nedjelja, i na rubu godine', () => {
    const list = [task('nedjelja', '2027-01-03'), task('ponedjeljak', '2027-01-04'), task('Stara godina', '2026-12-31')]
    expect(keys(list, [], '2026-12-28')).toMatchObject({ late: [], week: ['Stara godina', 'nedjelja'], later: ['ponedjeljak'] })
    expect(keys(list, [], '2027-01-03')).toMatchObject({ late: ['Stara godina'], week: ['nedjelja'], later: ['ponedjeljak'] })
    expect(keys(list, [], '2027-01-04')).toMatchObject({ late: ['Stara godina', 'nedjelja'], week: ['ponedjeljak'], later: [] })
  })

  it('višednevni koji traje je u ovom tjednu, ne i u gotovo', () => {
    expect(keys([], [event('2027-01-11', undefined, { endDate: '2027-01-20' })], '2027-01-14'))
      .toEqual({ late: [], week: ['e 01-11'], later: [], done: [] })
  })

  it('kvačica premješta tek kad to dopusti `isDone`', () => {
    const ticked = [task('a', '2027-01-14', { doneDate: '2027-01-14' })]
    expect(keys(ticked, [], '2027-01-14', () => false)).toMatchObject({ week: ['a'], done: [] })
    expect(keys([task('a', '2027-01-14')], [], '2027-01-14', () => true)).toMatchObject({ week: [], done: ['a'] })
  })
})
