import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/data/db'
import { addEvent, deleteOccurrence, moveEvent, moveOccurrence } from '../src/data/events'
import type { Mood, MoodScore, PlannerEvent, Task } from '../src/data/types'
import { addPlannedWorkout } from '../src/data/workouts'
import { eventError } from '../src/domain/events'
import { softHyphens } from '../src/domain/hyphens'
import { countMoods, describeMoods } from '../src/domain/moods'
import { occurrences } from '../src/domain/recurrence'
import { average, movedPosition, shownHours, snapStart, summarizeDays, weekSlots, type Slot, type WeekRecords } from '../src/domain/week'

const MONDAY = '2027-01-11'
let n = 0
const event = (date: string, startTime?: string, endTime?: string, extra: Partial<PlannerEvent> = {}): PlannerEvent =>
  ({ id: `e${n++}`, title: 'e', date, startTime, endTime, categoryId: 'k', excludedDates: [], updatedAt: 1, ...extra })
const task = (date: string, time?: string, extra: Partial<Task> = {}): Task =>
  ({ id: `t${n++}`, title: 't', date, time, categoryId: 'k', createdAt: 1, updatedAt: 1, ...extra })
const day = (events: PlannerEvent[], tasks: Task[] = [], index = 0) => weekSlots(events, tasks, MONDAY)[index]
const lanes = (slots: Slot[]) => slots.map((s) => [s.from / 60, s.lane, s.lanes])

describe('satnica', () => {
  it('stavke stoje na svom danu i vremenu, a bez vremena ih nema', () => {
    const week = weekSlots(
      [event('2027-01-05', '09:00', '10:30', { recurrence: { freq: 'weekly' } }), event(MONDAY)],
      [task('2027-01-17', '20:15', { doneDate: '2027-01-17' }), task(MONDAY), task('2027-01-18', '08:00')],
      MONDAY,
    )
    expect(week.map((d) => d.length)).toEqual([0, 1, 0, 0, 0, 0, 1])
    expect(week[1][0]).toMatchObject({ kind: 'event', from: 540, to: 630, time: '09:00–10:30', first: true })
    // Obaveza i događaj bez završetka crtaju se kao pola sata.
    expect(week[6][0]).toMatchObject({ kind: 'task', from: 1215, to: 1245, done: true })
    expect(day([event(MONDAY, '12:00')])[0]).toMatchObject({ from: 720, to: 750, time: '12:00' })
  })

  it('preko ponoći: dio u svakom danu, a završetak u ponoć nema nastavak', () => {
    const night = event(MONDAY, '22:00', '01:30', { endDate: '2027-01-12' })
    const week = weekSlots([night], [], MONDAY)
    expect(week[0]).toMatchObject([{ from: 1320, to: 1440, first: true, continues: true }])
    expect(week[1]).toMatchObject([{ from: 0, to: 90, first: false, continues: false }])
    expect(week[2]).toEqual([])
    expect(day([{ ...night, endTime: '00:00' }], [], 1)).toEqual([])
    // Počeo prošlog tjedna.
    expect(day([event('2027-01-10', '23:00', '02:00', { endDate: MONDAY })])).toMatchObject([{ from: 0, to: 120, first: false }])
  })

  it('preklopljene stavke su jedna pokraj druge, a uzastopne u punoj širini', () => {
    expect(lanes(day([event(MONDAY, '09:00', '10:00'), event(MONDAY, '10:00', '11:00')]))).toEqual([[9, 0, 1], [10, 0, 1]])
    expect(lanes(day([event(MONDAY, '13:00', '16:00'), event(MONDAY, '13:00', '14:00'), event(MONDAY, '14:00', '15:00'), event(MONDAY, '17:00', '18:00')])))
      .toEqual([[13, 0, 2], [13, 1, 2], [14, 1, 2], [17, 0, 1]])
    // Kratki događaj zauzima iscrtanih pola sata.
    expect(lanes(day([event(MONDAY, '08:00', '08:10'), event(MONDAY, '08:15', '09:00')]))).toEqual([[8, 0, 2], [8.25, 1, 2]])
    const groups = day([event(MONDAY, '09:00', '10:00'), event(MONDAY, '09:30', '11:00'), event(MONDAY, '12:00', '13:00')])
    expect(groups.map((s) => s.group)).toEqual([0, 0, 1])
  })

  it('sati su 7 do 21, a šire se samo prema potrebi', () => {
    expect(shownHours([])).toEqual({ first: 7, last: 21 })
    expect(shownHours(day([event(MONDAY, '05:45', '08:00'), event(MONDAY, '20:00', '22:30')]))).toEqual({ first: 5, last: 23 })
    expect(shownHours(day([event(MONDAY, '20:45')]))).toEqual({ first: 7, last: 22 })
    expect(shownHours(day([event(MONDAY, '23:50')]))).toEqual({ first: 7, last: 24 })
  })

  it('rub godine: isti tjedan u prosincu i siječnju, i zadnji tjedan 2027.', () => {
    const daily = event('2026-12-01', '08:00', '09:00', { recurrence: { freq: 'daily' } })
    expect(weekSlots([daily], [], '2026-12-28').map((d) => d[0].key.split(' ')[1])).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ])
    const last = weekSlots([event('2027-12-31', '23:00', '02:00', { endDate: '2028-01-01' })], [], '2027-12-27')
    expect(last.map((d) => d.length)).toEqual([0, 0, 0, 0, 1, 1, 0])
  })

  it('premještanje ide po 15 minuta i ostaje u prikazanim satima', () => {
    const hours = { first: 7, last: 21 }
    const hour = { from: 540, to: 600, continues: false }
    expect(snapStart(548, hour, hours)).toBe(555)
    expect(snapStart(100, hour, hours)).toBe(420)
    expect(snapStart(2000, hour, hours)).toBe(1200)
    expect(snapStart(2000, { ...hour, to: 590 }, hours)).toBe(1200)
    expect(snapStart(2000, { from: 1320, to: 1440, continues: true }, { first: 7, last: 24 })).toBe(1425)
  })

  it('trajanje ostaje isto i kad završetak prijeđe ponoć ili se vrati ispred nje', () => {
    expect(movedPosition(event(MONDAY, '21:00', '23:00'), MONDAY, 1, 120))
      .toEqual({ date: '2027-01-12', startTime: '23:00', endDate: '2027-01-13', endTime: '01:00' })
    expect(movedPosition(event(MONDAY, '22:00', '01:00', { endDate: '2027-01-12' }), MONDAY, 0, -120))
      .toEqual({ date: MONDAY, startTime: '20:00', endDate: undefined, endTime: '23:00' })
    expect(movedPosition(event('2026-12-31', '10:00', undefined, { endDate: '2027-01-02' }), '2026-12-31', 1, 15))
      .toEqual({ date: '2027-01-01', startTime: '10:15', endDate: '2027-01-03', endTime: undefined })
  })
})

describe('pokazatelji', () => {
  const stamp = { createdAt: 1, updatedAt: 1 }
  const empty: WeekRecords = { monday: '2026-12-28', sleep: [], drinks: [], workouts: [], goals: [], medications: [], plans: [], intakes: [] }

  it('dani bez unosa ne ulaze u prosjek', () => {
    const days = summarizeDays({
      ...empty,
      sleep: [{ date: '2026-12-31', bedTime: '23:00', wakeTime: '07:00', updatedAt: 1 }, { date: '2027-01-01', bedTime: '02:00', wakeTime: '08:00', updatedAt: 1 }],
      drinks: [300, 700].map((ml, i) => ({ id: `${i}`, date: '2027-01-03', ml, ...stamp })),
      goals: [{ from: '2027-01-01', sleepGoalMin: 420, waterGoalMl: 1500, stepGoal: 1, updatedAt: 1 }],
    }, '2027-01-14')
    expect(days.map((d) => d.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(days.map((d) => d.sleep)).toEqual([undefined, undefined, undefined, 480, 360, undefined, undefined])
    expect(average(days.map((d) => d.sleep))).toEqual({ value: 420, days: 2 })
    expect(average(days.map((d) => d.water))).toEqual({ value: 1000, days: 1 })
    expect(average([undefined])).toEqual({ value: undefined, days: 0 })
    // Cilj vrijedi od svog dana.
    expect([days[3], days[4]].map((d) => d.goals.waterGoalMl)).toEqual([2000, 1500])
  })

  it('lijekovi: samo broj uzetih i neoznačenih, bez budućih dana', () => {
    const plan = { from: '2026-12-01', start: '2026-12-01', state: 'active' as const, updatedAt: 1 }
    const days = summarizeDays({
      ...empty,
      medications: ['a', 'b'].map((id) => ({ id, name: id, ...stamp })),
      plans: [
        { ...plan, medicationId: 'a', kind: 'scheduled', slots: [{ part: 'morning' }, { part: 'evening' }] },
        { ...plan, medicationId: 'b', kind: 'asNeeded', slots: [] },
      ],
      intakes: [
        { id: '1', medicationId: 'a', date: '2026-12-28', part: 'morning', ...stamp },
        { id: '2', medicationId: 'b', date: '2026-12-28', ...stamp },
      ],
    }, '2026-12-29')
    expect(days.slice(0, 3).map((d) => [d.taken, d.unmarked])).toEqual([[2, 1], [0, 2], [0, 0]])
  })
})

describe('premještanje u bazi', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })
  const fields = { title: 'Pilates', categoryId: 'k', date: '2027-01-05', startTime: '18:30', endTime: '19:30', recurrence: { freq: 'weekly' as const, until: '2027-06-29' } }
  const snapshot = async () => JSON.stringify([await db.events.toArray(), await db.workouts.toArray()], (key, value) => (key === 'updatedAt' ? undefined : value))
  const starts = async (id: string) => occurrences((await db.events.get(id))!, '2027-01-01', '2027-01-31').map((o) => o.start)
  async function series() {
    const id = await addEvent(fields)
    await deleteOccurrence(id, '2027-01-26')
    await addPlannedWorkout({ event: (await db.events.get(id))!, start: '2027-01-12', end: '2027-01-12' }, { type: 'Pilates', durationMin: 60, intensity: 2 })
    return id
  }

  it('samo taj: ostatak niza je isti, trening ostaje vezan, poništavanje vraća sve', async () => {
    const id = await series()
    const before = await snapshot()
    const undo = await moveOccurrence(id, '2027-01-12', 1, -45)
    expect(await starts(id)).toEqual(['2027-01-05', '2027-01-19'])
    expect(await db.events.get(id)).toMatchObject(fields)
    const single = (await db.events.toArray()).find((e) => e.id !== id)!
    expect(single).toMatchObject({ title: 'Pilates', date: '2027-01-13', startTime: '17:45', endTime: '18:45', excludedDates: [] })
    expect(single).not.toHaveProperty('recurrence')
    // Dan kad je trening odrađen ne mijenja se.
    expect(await db.workouts.toArray()).toMatchObject([{ eventId: single.id, occurrenceDate: '2027-01-13', date: '2027-01-12' }])
    await undo()
    expect(await snapshot()).toBe(before)
  })

  it('samo taj, kad je zadnji u nizu', async () => {
    const id = await addEvent({ ...fields, recurrence: { freq: 'weekly', until: '2027-01-05' } })
    const before = await snapshot()
    const undo = await moveOccurrence(id, '2027-01-05', 2, 0)
    expect(await db.events.toArray()).toMatchObject([{ date: '2027-01-07' }])
    await undo()
    expect(await snapshot()).toBe(before)
  })

  it('cijeli niz: drugo vrijeme čuva obrisane dane, drugi dan ih vraća, oboje se može poništiti', async () => {
    const id = await series()
    const before = await snapshot()
    let undo = await moveEvent(id, 0, 60)
    expect(await db.events.get(id)).toMatchObject({ ...fields, startTime: '19:30', endTime: '20:30', excludedDates: ['2027-01-26'] })
    await undo()
    expect(await snapshot()).toBe(before)

    undo = await moveEvent(id, 2, 0)
    expect(await starts(id)).toEqual(['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28'])
    expect((await db.events.get(id))!.recurrence).toEqual({ freq: 'weekly', until: '2027-07-01' })
    expect(await db.workouts.toArray()).toMatchObject([{ eventId: id, occurrenceDate: '2027-01-14', date: '2027-01-12' }])
    // Izmjena napravljena prije poništavanja ostaje.
    await db.events.update(id, { title: 'Joga' })
    await undo()
    expect(await snapshot()).toBe(before.replace('Pilates', 'Joga'))
  })

  it('dnevni niz ne može prijeći ponoć', () => {
    const daily = event(MONDAY, '22:00', '23:00', { recurrence: { freq: 'daily' } })
    expect(eventError({ ...daily, ...movedPosition(daily, MONDAY, 0, 60) })).toBeTruthy()
    expect(eventError({ ...daily, ...movedPosition(daily, MONDAY, 1, 45) })).toBeUndefined()
  })
})

describe('raspoloženje', () => {
  const moods = (month: string, scores: MoodScore[]): Mood[] =>
    scores.map((score, i) => ({ date: `${month}-${String(i + 1).padStart(2, '0')}`, score, updatedAt: 1 }))

  it('broji dane po ocjeni i uspoređuje siječanj s prosincem prošle godine', () => {
    const all = [...moods('2026-12', [1, 5, 5]), ...moods('2027-01', [4, 4]), ...moods('2027-12', [3])]
    expect(countMoods(all, '2027-01')).toEqual({ 1: 0, 2: 0, 3: 0, 4: 2, 5: 0 })
    expect(countMoods(all, '2026-12')).toEqual({ 1: 1, 2: 0, 3: 0, 4: 0, 5: 2 })
    expect(describeMoods(all, '2027-01')).toBe('Dana s unosom: 2 u siječnju, 3 u prosincu 2026.')
    expect(describeMoods(all, '2027-12')).toBe('Dana s unosom: 1 u prosincu, 0 u studenome.')
    expect(describeMoods(all, '2027-02')).toBe('U veljači još nema unosa. Raspoloženje se upisuje na Početnoj i u Self careu.')
  })
})

it('meki prijelomi između slogova, lj, nj i dž ostaju zajedno', () => {
  const split = (text: string) => softHyphens(text).replaceAll('\u00ad', '-')
  expect(split('Predavanje')).toBe('Pre-da-va-nje')
  expect(split('Ponedjeljak')).toBe('Po-ned-je-ljak')
  expect(split('Test ulje i 2027')).toBe('Test ulje i 2027')
  expect(softHyphens('Statistika, vježbe').replaceAll('\u00ad', '')).toBe('Statistika, vježbe')
})
