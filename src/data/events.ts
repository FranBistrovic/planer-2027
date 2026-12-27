import type { DateStr } from '../domain/dates'
import { db } from './db'

/** Događaji koji obuhvaćaju dan, cjelodnevni prvi. Ponavljanja stižu s kalendarom. */
export async function listEventsForDay(date: DateStr) {
  const events = await db.events
    .where('date').belowOrEqual(date)
    .filter((e) => (e.endDate ?? e.date) >= date)
    .toArray()
  return events.sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''))
}
