import type { DateStr } from '../domain/dates'
import type { EventFields } from '../domain/events'
import { hasOccurrence, movesSeries, occurrences } from '../domain/recurrence'
import { listCategories } from './categories'
import { db } from './db'
import { useLive } from './live'
import type { PlannerEvent } from './types'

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

/** Prazna polja se ne spremaju, a kraj postoji samo uz početak. */
function clean(event: PlannerEvent): PlannerEvent {
  const valid = {
    ...event,
    endDate: event.endDate && event.endDate > event.date ? event.endDate : undefined,
    endTime: event.startTime ? event.endTime : undefined,
  }
  return Object.fromEntries(Object.entries(valid).filter(([, value]) => value !== undefined)) as unknown as PlannerEvent
}

export const addEvent = (fields: EventFields): Promise<string> =>
  db.events.add(clean({ ...fields, id: crypto.randomUUID(), excludedDates: [], updatedAt: Date.now() }))

/**
 * Mijenja cijeli niz. Promjena početka ili učestalosti u istoj transakciji prazni
 * obrisana pojavljivanja; ostale ih izmjene čuvaju. Zapisi treninga ostaju.
 */
export function updateEvent(id: string, fields: EventFields): Promise<void> {
  return db.transaction('rw', db.events, async () => {
    const event = await db.events.get(id)
    if (!event) return
    const excludedDates = movesSeries(event, fields) ? [] : event.excludedDates
    await db.events.put(clean({ ...event, ...fields, excludedDates, updatedAt: Date.now() }))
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

async function loadAgenda() {
  const [categories, events, tasks] = await Promise.all([listCategories(), db.events.toArray(), db.tasks.toArray()])
  return { categories, events, tasks }
}
export type Agenda = Awaited<ReturnType<typeof loadAgenda>>

/** Svi događaji i obaveze za Kalendar i Faks. Jedan ključ, pa listanje ne čeka bazu. */
export const useAgenda = () => useLive('kalendar', loadAgenda)
