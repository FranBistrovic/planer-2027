import type { PlannerEvent, Task } from '../data/types'
import { addDays, startOfWeek, type DateStr } from './dates'
import { lastBefore, nextAfter, occurrenceKey, occurrences, type Occurrence } from './recurrence'

export type StudyItem =
  | { key: string; date: DateStr | undefined; task: Task; occurrence?: undefined }
  | { key: string; date: DateStr; occurrence: Occurrence; task?: undefined }

export interface StudyGroups {
  late: StudyItem[]
  week: StudyItem[]
  later: StudyItem[]
  done: StudyItem[]
}

// Veće od svakog datuma i vremena.
const LAST = '~'

const sortKey = (i: StudyItem) => [
  i.date ?? LAST,
  i.occurrence ? i.occurrence.event.startTime ?? '' : i.task.time ?? LAST,
]
const compare = (a: string[], b: string[]) => {
  const i = a.findIndex((value, k) => value !== b[k])
  return i < 0 ? 0 : a[i] < b[i] ? -1 : 1
}

/**
 * Skupine ekrana Faks nad obavezama i događajima te kategorije. Niz u "ovaj tjedan"
 * daje svako pojavljivanje, u "kasnije" samo sljedeće, a u "gotovo" samo zadnje.
 * `isDone` smije kasniti za podacima, da se kvačica vidi prije premještanja.
 */
export function studyGroups(
  tasks: Task[],
  events: PlannerEvent[],
  today: DateStr,
  isDone: (task: Task) => boolean = (t) => !!t.doneDate,
): StudyGroups {
  const sunday = addDays(startOfWeek(today), 6)
  const groups: StudyGroups = { late: [], week: [], later: [], done: [] }
  for (const task of [...tasks].sort((a, b) => a.createdAt - b.createdAt)) {
    const { date } = task
    const group = isDone(task) ? 'done' : !date || date > sunday ? 'later' : date < today ? 'late' : 'week'
    groups[group].push({ key: task.id, date, task })
  }
  const item = (occurrence: Occurrence): StudyItem => ({ key: occurrenceKey(occurrence), date: occurrence.start, occurrence })
  for (const event of events) {
    groups.week.push(...occurrences(event, today, sunday).map(item))
    const next = nextAfter(event, sunday)
    if (next) groups.later.push(item(next))
    const last = lastBefore(event, today)
    if (last) groups.done.push(item(last))
  }
  for (const name of ['late', 'week', 'later'] as const) groups[name].sort((a, b) => compare(sortKey(a), sortKey(b)))
  const finished = (i: StudyItem) => (i.occurrence ? i.occurrence.end : i.task.doneDate ?? today)
  groups.done.sort((a, b) => compare([finished(b), ...sortKey(b)], [finished(a), ...sortKey(a)]))
  return groups
}
