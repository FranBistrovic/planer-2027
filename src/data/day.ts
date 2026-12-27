import type { DateStr } from '../domain/dates'
import { listCategories } from './categories'
import { db } from './db'
import { listEventsForDay } from './events'
import { useLive } from './live'
import { listTasksForDay } from './tasks'

/** Sve što ekran Dan prikazuje, učitano odjednom da se dijelovi ne pojavljuju jedan po jedan. */
async function loadDay(date: DateStr, today: DateStr) {
  const [settings, categories, tasks, events] = await Promise.all([
    db.settings.get('settings'),
    listCategories(),
    listTasksForDay(date, today),
    listEventsForDay(date),
  ])
  return { date, today, name: settings?.name, categories, tasks, events }
}

export type DayData = Awaited<ReturnType<typeof loadDay>>

export const useDay = (date: DateStr, today: DateStr) => useLive(`dan ${date} ${today}`, () => loadDay(date, today))
