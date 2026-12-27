import type { PlannerEvent, Recurrence } from '../data/types'
import { addDays, addMonths, datesOfMonth, diffDays, diffMonths, type DateStr } from './dates'

/** Jedno pojavljivanje događaja; `start` ga označava unutar niza. */
export interface Occurrence {
  event: PlannerEvent
  start: DateStr
  end: DateStr
}

export const occurrenceKey = ({ event, start }: Pick<Occurrence, 'event' | 'start'>) => `${event.id} ${start}`

/** Najmanji i najveći razmak dvaju pojavljivanja u danima. */
const GAP: Record<Recurrence['freq'], [min: number, max: number]> = {
  daily: [1, 1], weekly: [7, 7], monthly: [28, 31], yearly: [365, 366],
}
export const minGap = (freq: Recurrence['freq']) => GAP[freq][0]

/** Uvijek se računa od početka, pa 31. u kraćem mjesecu ne pomiče kasnija pojavljivanja. */
function nthStart(date: DateStr, freq: Recurrence['freq'], n: number): DateStr {
  if (freq === 'daily') return addDays(date, n)
  if (freq === 'weekly') return addDays(date, 7 * n)
  const month = addMonths(date.slice(0, 7), freq === 'monthly' ? n : 12 * n)
  const days = datesOfMonth(month)
  return days[Math.min(Number(date.slice(8)), days.length) - 1]
}

/** Prvi redni broj vrijedan provjere, da se dugi niz ne prolazi od početka. */
function firstIndex(date: DateStr, freq: Recurrence['freq'], from: DateStr) {
  const steps = freq === 'daily' ? diffDays(date, from)
    : freq === 'weekly' ? Math.floor(diffDays(date, from) / 7)
    : Math.floor(diffMonths(date, from) / (freq === 'monthly' ? 1 : 12))
  return Math.max(0, steps - 1)
}

const length = (event: PlannerEvent) => Math.max(0, event.endDate ? diffDays(event.date, event.endDate) : 0)

/** Pojavljivanja koja dodiruju raspon, i ona koja su počela prije njega. */
export function occurrences(event: PlannerEvent, from: DateStr, to: DateStr): Occurrence[] {
  const { date, recurrence, excludedDates } = event
  const days = length(event)
  const result: Occurrence[] = []
  const first = recurrence ? firstIndex(date, recurrence.freq, addDays(from, -days)) : 0
  // Granica postoji i kad godina prijeđe četiri znamenke, pa se datumi više ne uspoređuju točno.
  const last = first + Math.max(0, diffDays(from, to)) + days + 3
  for (let n = first; n <= last; n++) {
    const start = recurrence ? nthStart(date, recurrence.freq, n) : date
    if (start > to || (recurrence?.until && start > recurrence.until)) break
    const end = addDays(start, days)
    if (end >= from && !excludedDates.includes(start)) result.push({ event, start, end })
    if (!recurrence) break
  }
  return result
}

/** Dovoljno dugo razdoblje da u njemu ostane barem jedno neobrisano pojavljivanje. */
const reach = (event: PlannerEvent) =>
  event.recurrence ? GAP[event.recurrence.freq][1] * (event.excludedDates.length + 2) : 0

/** Prvo pojavljivanje koje počinje nakon zadanog dana. */
export function nextAfter(event: PlannerEvent, date: DateStr): Occurrence | undefined {
  const from = event.date > date ? event.date : addDays(date, 1)
  return occurrences(event, from, addDays(from, reach(event))).find((o) => o.start > date)
}

/** Zadnje pojavljivanje koje je završilo prije zadanog dana. */
export function lastBefore(event: PlannerEvent, date: DateStr): Occurrence | undefined {
  const until = event.recurrence?.until
  const to = until && until < date ? until : addDays(date, -1)
  return occurrences(event, addDays(to, -reach(event) - length(event)), to).filter((o) => o.end < date).at(-1)
}

/** Niz kojem su obrisana sva pojavljivanja više se nigdje ne bi vidio. */
export const hasOccurrence = (event: PlannerEvent) => !!nextAfter(event, addDays(event.date, -1))

type Schedule = Pick<PlannerEvent, 'date' | 'recurrence'>

/** Promjena početka ili učestalosti pomiče niz, pa stari obrisani dani više ne vrijede. */
export const movesSeries = (before: Schedule, after: Schedule) =>
  before.date !== after.date || before.recurrence?.freq !== after.recurrence?.freq
