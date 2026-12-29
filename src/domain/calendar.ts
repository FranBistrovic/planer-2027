import type { Category, Deal, PlannerEvent, StudyKind, Task } from '../data/types'
import { addDays, startOfWeek, type DateStr } from './dates'
import { occurrenceKey, occurrences } from './recurrence'
import { DEAL_KINDS } from './deals'
import type { Trip } from './wishes'

export interface CalendarItem {
  /** Za putovanje je to ID želje, a za dogovor njegov ID. */
  key: string
  kind: 'event' | 'task' | 'trip' | 'deal'
  title: string
  categoryId: string
  time?: string
  studyKind?: StudyKind
  done: boolean
}

export type CategoryLook = Pick<Category, 'name' | 'icon' | 'shade'>

/** Putovanja nemaju kategoriju korisnika, ali se u kalendaru prikazuju kao da je imaju. */
export const TRIP_LOOK: CategoryLook = { name: 'Putovanje', icon: 'plane', shade: 2 }
const TRIP_CATEGORY = 'putovanje'
const dealCategory = (kind: Deal['kind']) => `dogovor-${kind}`

/** Izgled po `categoryId` stavke kalendara. */
export const categoryLooks = (categories: Category[]) =>
  new Map<string, CategoryLook>([
    [TRIP_CATEGORY, TRIP_LOOK],
    ...DEAL_KINDS.map(({ kind, name, icon, shade }) => [dealCategory(kind), { name: `Dogovor, ${name.toLowerCase()}`, icon, shade }] as const),
    ...categories.map((c) => [c.id, c] as const),
  ])

const rank = (i: CalendarItem) => (i.done ? 3 : i.time ? 1 : i.kind === 'task' ? 2 : 0)

/** Stavke po danima: putovanja, dogovori kojima je rok taj dan, cjelodnevni događaji, pa po vremenu, pa obaveze bez vremena, a gotove zadnje. */
export function itemsByDay(events: PlannerEvent[], tasks: Task[], trips: Trip[], from: DateStr, to: DateStr, deals: Deal[] = []): Map<DateStr, CalendarItem[]> {
  const days = new Map<DateStr, CalendarItem[]>()
  const put = (date: DateStr, item: CalendarItem) => {
    const list = days.get(date)
    if (list) list.push(item)
    else days.set(date, [item])
  }
  const putAll = (start: DateStr, end: DateStr, item: CalendarItem) => {
    for (let d = start < from ? from : start; d <= end && d <= to; d = addDays(d, 1)) put(d, item)
  }
  for (const { wishId, title, start, end } of trips) {
    putAll(start, end, { key: wishId, kind: 'trip', title, categoryId: TRIP_CATEGORY, done: false })
  }
  for (const { id, kind, title, dueDate } of deals) {
    if (dueDate) putAll(dueDate, dueDate, { key: id, kind: 'deal', title, categoryId: dealCategory(kind), done: false })
  }
  for (const event of events) {
    for (const o of occurrences(event, from, to)) {
      putAll(o.start, o.end, {
        key: occurrenceKey(o), kind: 'event', title: event.title, categoryId: event.categoryId, time: event.startTime, studyKind: event.studyKind, done: false,
      })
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
