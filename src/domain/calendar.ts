import type { PlannerEvent, Task } from '../data/types'
import { addDays, startOfWeek, type DateStr } from './dates'
import { occurrenceKey, occurrences } from './recurrence'

export interface CalendarItem {
  key: string
  kind: 'event' | 'task'
  title: string
  categoryId: string
  time?: string
  done: boolean
}

const rank = (i: CalendarItem) => (i.done ? 3 : i.time ? 1 : i.kind === 'event' ? 0 : 2)

/** Stavke po danima: cjelodnevni događaji, pa po vremenu, pa obaveze bez vremena, a gotove zadnje. */
export function itemsByDay(events: PlannerEvent[], tasks: Task[], from: DateStr, to: DateStr): Map<DateStr, CalendarItem[]> {
  const days = new Map<DateStr, CalendarItem[]>()
  const put = (date: DateStr, item: CalendarItem) => {
    const list = days.get(date)
    if (list) list.push(item)
    else days.set(date, [item])
  }
  for (const event of events) {
    for (const o of occurrences(event, from, to)) {
      const item: CalendarItem = {
        key: occurrenceKey(o), kind: 'event', title: event.title, categoryId: event.categoryId, time: event.startTime, done: false,
      }
      for (let d = o.start < from ? from : o.start; d <= o.end && d <= to; d = addDays(d, 1)) put(d, item)
    }
  }
  for (const t of tasks) {
    if (t.date && t.date >= from && t.date <= to) {
      put(t.date, { key: t.id, kind: 'task', title: t.title, categoryId: t.categoryId, time: t.time, done: !!t.doneDate })
    }
  }
  for (const list of days.values()) list.sort((a, b) => rank(a) - rank(b) || (a.time ?? '').localeCompare(b.time ?? ''))
  return days
}

/** Tjedni koji pokrivaju mjesec "YYYY-MM", od ponedjeljka do nedjelje. */
export function monthGrid(dates: DateStr[]): DateStr[] {
  const first = startOfWeek(dates[0])
  const last = addDays(startOfWeek(dates.at(-1)!), 6)
  const grid: DateStr[] = []
  for (let d = first; d <= last; d = addDays(d, 1)) grid.push(d)
  return grid
}

/** Mjesec na koji se odnosi prikazani tjedan ili godina: zapamćeni, pa današnji, ako mu pripadaju. */
export function monthOfWeek(monday: DateStr, today: DateStr, remembered?: string): string {
  const months = [monday, addDays(monday, 6)].map((d) => d.slice(0, 7))
  if (remembered && months.includes(remembered)) return remembered
  // Četvrtak je u mjesecu kojem pripada većina tjedna.
  return (startOfWeek(today) === monday ? today : addDays(monday, 3)).slice(0, 7)
}

export function monthOfYear(year: string, today: DateStr, remembered?: string): string {
  return [remembered, today.slice(0, 7)].find((m) => m?.startsWith(`${year}-`)) ?? `${year}-01`
}

export const weekOfMonth = (month: string, today: DateStr) => startOfWeek(today.startsWith(month) ? today : `${month}-01`)
