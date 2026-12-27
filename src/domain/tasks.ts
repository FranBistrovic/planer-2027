import type { Task } from '../data/types'
import { formatShort, type DateStr } from './dates'
import { occurrenceKey, type Occurrence } from './recurrence'

type Dated = Pick<Task, 'date' | 'doneDate'>

/** Zaostalost se računa, nikad ne sprema. Vrijeme na nju ne utječe. */
export const isOverdue = (task: Dated, today: DateStr) => !task.doneDate && !!task.date && task.date < today

/**
 * Današnji dan uz svoje obaveze prikazuje i zaostale te nezavršene bez datuma.
 * Ostali dani prikazuju samo obaveze s tim datumom i one dovršene tog dana.
 */
export function isShownOn(task: Dated, date: DateStr, today: DateStr) {
  if (task.date === date || task.doneDate === date) return true
  return date === today && !task.doneDate && (!task.date || task.date < today)
}

export type Entry =
  | { kind: 'task'; id: string; task: Task }
  | { kind: 'event'; id: string; occurrence: Occurrence }

// Veće od svakog datuma i vremena: ono što ih nema dolazi iza.
const LAST = '~'

/**
 * Redoslijed u kategoriji: zaostale iz ranijih dana, zatim događaji i obaveze s
 * vremenom zajedno, pa bez vremena (bez datuma zadnje), a gotove na dnu.
 * `isDone` smije kasniti za podacima, da se kvačica vidi prije premještanja.
 */
export function orderEntries(
  tasks: Task[],
  events: Occurrence[],
  date: DateStr,
  isDone: (task: Task) => boolean = (t) => !!t.doneDate,
): Entry[] {
  const rows = [
    ...events.map((occurrence) => ({
      entry: { kind: 'event', id: occurrenceKey(occurrence), occurrence } as Entry,
      key: occurrence.event.startTime ? [1, occurrence.event.startTime, '', 0] : [2, '', '', 0],
    })),
    ...tasks.map((task) => {
      const late = !!task.date && task.date < date
      const time = task.time ?? LAST
      const day = task.date ?? LAST
      return {
        entry: { kind: 'task', id: task.id, task } as Entry,
        key: isDone(task) ? [3, time, day, task.createdAt]
          : late ? [0, day, time, task.createdAt]
          : task.time ? [1, time, day, task.createdAt]
          : [2, day, '', task.createdAt],
      }
    }),
  ]
  return rows
    .sort((a, b) => {
      const i = a.key.findIndex((value, k) => value !== b.key[k])
      return i < 0 ? 0 : a.key[i] < b.key[i] ? -1 : 1
    })
    .map((row) => row.entry)
}

/** Poruka kad obaveza nakon izmjene više nije na prikazanom danu. */
export const movedMessage = (task: Dated, today: DateStr) =>
  task.date ? `Obaveza je sada na danu ${formatShort(task.date, today)}` : 'Obaveza bez datuma vidi se na današnjem danu'
