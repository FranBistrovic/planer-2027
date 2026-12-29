import { addDays, type DateStr } from '../domain/dates'
import type { EventFields } from '../domain/events'
import { hasOccurrence, movesSeries, occurrences } from '../domain/recurrence'
import { movedPosition } from '../domain/week'
import { openDeals } from '../domain/deals'
import { tripsOf } from '../domain/wishes'
import { listCategories } from './categories'
import { db } from './db'
import { useLive } from './live'
import { restoreTask, withValidTime, type TaskFields } from './tasks'
import type { PlannerEvent, Undo } from './types'

/** Pojavljivanja koja obuhvaćaju dan, cjelodnevna prva. */
export async function listEventsForDay(date: DateStr) {
  const events = await db.events.where('date').belowOrEqual(date).toArray()
  return events
    .flatMap((e) => occurrences(e, date, date))
    .sort((a, b) => (a.event.startTime ?? '').localeCompare(b.event.startTime ?? ''))
}

/** Ključevi pojavljivanja (`occurrenceKey`) za koja postoji zapis treninga. */
export async function listTrained(eventIds: string[]): Promise<Set<string>> {
  const workouts = await db.workouts.where('eventId').anyOf(eventIds).toArray()
  return new Set(workouts.map((w) => `${w.eventId} ${w.occurrenceDate}`))
}

/** Prazna polja se ne spremaju, kraj postoji samo uz početak, a ispit se ne ponavlja. */
function clean(event: PlannerEvent): PlannerEvent {
  const valid = {
    ...event,
    endDate: event.endDate && event.endDate > event.date ? event.endDate : undefined,
    endTime: event.startTime ? event.endTime : undefined,
    recurrence: event.studyKind === 'exam' ? undefined : event.recurrence,
  }
  return Object.fromEntries(Object.entries(valid).filter(([, value]) => value !== undefined)) as unknown as PlannerEvent
}

export const addEvent = (fields: EventFields): Promise<string> =>
  db.events.add(clean({ ...fields, id: crypto.randomUUID(), excludedDates: [], updatedAt: Date.now() }))

/**
 * Mijenja cijeli niz. Promjena početka ili učestalosti u istoj transakciji prazni
 * obrisana pojavljivanja; ostale ih izmjene čuvaju. Zapisi treninga ostaju.
 */
export function updateEvent(id: string, fields: EventFields): Promise<Undo> {
  return db.transaction('rw', db.events, async () => {
    const event = await db.events.get(id)
    if (!event) return async () => {}
    const excludedDates = movesSeries(event, fields) ? [] : event.excludedDates
    await db.events.put(clean({ ...event, ...fields, excludedDates, updatedAt: Date.now() }))

    return () => db.transaction('rw', db.events, async () => {
      if (await db.events.get(id)) await restoreEvent(event)
    })
  })
}

/**
 * Obaveza postaje događaj. Zapis zadržava ID, a obje tablice mijenja ista transakcija,
 * pa ni u jednom trenutku ne postoje oba. "Poništi" vraća obavezu sa svim poljima.
 */
export function taskToEvent(id: string, fields: EventFields): Promise<Undo> {
  return db.transaction('rw', db.tasks, db.events, async () => {
    const task = await db.tasks.get(id)
    if (!task) throw new Error('Obaveza više ne postoji')
    await db.tasks.delete(id)
    await db.events.add(clean({ ...fields, id, excludedDates: [], updatedAt: Date.now() }))

    return () => db.transaction('rw', db.tasks, db.events, async () => {
      if (!(await db.events.get(id))) return
      await db.events.delete(id)
      await restoreTask(task)
    })
  })
}

/** Događaj postaje obaveza; od cijelog niza ostaje samo ona. Obrat od `taskToEvent`. */
export function eventToTask(id: string, fields: TaskFields): Promise<Undo> {
  return db.transaction('rw', db.tasks, db.events, async () => {
    const event = await db.events.get(id)
    if (!event) throw new Error('Događaj više ne postoji')
    const now = Date.now()
    await db.events.delete(id)
    await db.tasks.add(withValidTime({ ...fields, id, createdAt: now, updatedAt: now }))

    return () => db.transaction('rw', db.tasks, db.events, async () => {
      if (!(await db.tasks.get(id))) return
      await db.tasks.delete(id)
      await restoreEvent(event)
    })
  })
}

/** Briše događaj ili cijeli niz. Zapisi treninga ostaju. */
export const deleteEvent = (id: string) => db.events.delete(id)
export const restoreEvent = (event: PlannerEvent) => db.events.put({ ...event, updatedAt: Date.now() })

/** Briše samo jedno pojavljivanje; niz bez ijednog preostalog briše se cijeli. */
export function deleteOccurrence(id: string, start: DateStr): Promise<void> {
  return db.transaction('rw', db.events, async () => {
    const event = await db.events.get(id)
    if (!event || event.excludedDates.includes(start)) return
    const next = { ...event, excludedDates: [...event.excludedDates, start].sort(), updatedAt: Date.now() }
    if (hasOccurrence(next)) await db.events.put(next)
    else await db.events.delete(id)
  })
}

/** Poništava `deleteOccurrence`; `event` je zapis prije brisanja. */
export function restoreOccurrence(event: PlannerEvent, start: DateStr): Promise<void> {
  return db.transaction('rw', db.events, async () => {
    const current = (await db.events.get(event.id)) ?? event
    await db.events.put({ ...current, excludedDates: current.excludedDates.filter((d) => d !== start), updatedAt: Date.now() })
  })
}

/** Odrađeni treninzi ostaju vezani uz premješteni plan; sam dan treninga se ne mijenja. */
const relink = (from: string, to: string, date: (occurrence: DateStr) => DateStr | undefined) =>
  db.workouts.where({ eventId: from }).modify((w) => {
    const next = w.occurrenceDate && date(w.occurrenceDate)
    if (next) Object.assign(w, { eventId: to, occurrenceDate: next, updatedAt: Date.now() })
  })

/**
 * Premješta događaj ili cijeli niz. Kao i u uređivanju, drugi dan početka prazni
 * obrisana pojavljivanja, a samo drugo vrijeme ih čuva.
 */
export function moveEvent(id: string, days: number, minutes: number): Promise<Undo> {
  return db.transaction('rw', db.events, db.workouts, async () => {
    const before = await db.events.get(id)
    if (!before?.startTime) throw new Error('Događaj više ne postoji')
    const moved = movedPosition(before, before.date, days, minutes)
    const recurrence = before.recurrence?.until
      ? { ...before.recurrence, until: addDays(before.recurrence.until, days) }
      : before.recurrence
    const excludedDates = moved.date === before.date ? before.excludedDates : []
    await db.events.put(clean({ ...before, ...moved, recurrence, excludedDates, updatedAt: Date.now() }))
    if (days) await relink(id, id, (d) => addDays(d, days))

    return () => db.transaction('rw', db.events, db.workouts, async () => {
      const current = await db.events.get(id)
      if (!current) return
      const { date, endDate, startTime, endTime } = before
      await db.events.put(clean({
        ...current, date, endDate, startTime, endTime, recurrence: before.recurrence, excludedDates: before.excludedDates, updatedAt: Date.now(),
      }))
      if (days) await relink(id, id, (d) => addDays(d, -days))
    })
  })
}

/** Premješta samo jedno pojavljivanje: ono postaje zaseban događaj, a ostatak niza je isti. */
export function moveOccurrence(id: string, start: DateStr, days: number, minutes: number): Promise<Undo> {
  return db.transaction('rw', db.events, db.workouts, async () => {
    const series = await db.events.get(id)
    if (!series?.startTime || series.excludedDates.includes(start)) throw new Error('Događaj više ne postoji')
    const single = clean({
      ...series, ...movedPosition(series, start, days, minutes), id: crypto.randomUUID(), recurrence: undefined, excludedDates: [], updatedAt: Date.now(),
    })
    await db.events.add(single)
    await deleteOccurrence(id, start)
    await relink(id, single.id, (d) => (d === start ? single.date : undefined))

    return () => db.transaction('rw', db.events, db.workouts, async () => {
      await db.events.delete(single.id)
      await restoreOccurrence(series, start)
      await relink(single.id, id, () => start)
    })
  })
}

async function loadAgenda() {
  const [categories, events, tasks, wishes, deals] = await Promise.all([
    listCategories(), db.events.toArray(), db.tasks.toArray(), db.wishes.toArray(), db.deals.toArray(),
  ])
  return { categories, events, tasks, trips: tripsOf(wishes), deals: openDeals(deals) }
}
export type Agenda = Awaited<ReturnType<typeof loadAgenda>>

/** Svi događaji, obaveze, uplaćena putovanja i neispunjeni dogovori za Kalendar i Faks. Jedan ključ, pa listanje ne čeka bazu. */
export const useAgenda = () => useLive('kalendar', loadAgenda)
