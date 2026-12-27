import type { Task } from '../data/types'
import { formatShort, type DateStr } from './dates'

type Dated = Pick<Task, 'date' | 'doneDate'>

/** Zaostalost se računa, nikad ne sprema. */
export const isOverdue = (task: Dated, today: DateStr) => !task.doneDate && !!task.date && task.date < today

/**
 * Današnji dan uz svoje obaveze prikazuje i zaostale te nezavršene bez datuma.
 * Ostali dani prikazuju samo obaveze s tim datumom i one dovršene tog dana.
 */
export function isShownOn(task: Dated, date: DateStr, today: DateStr) {
  if (task.date === date || task.doneDate === date) return true
  return date === today && !task.doneDate && (!task.date || task.date < today)
}

/**
 * Po datumu (zaostale su zato prve), a bez datuma na kraju. Kvačica ne utječe
 * na redoslijed, da obaveza ne pobjegne ispod prsta.
 */
export function tasksForDay(tasks: Task[], date: DateStr, today: DateStr): Task[] {
  return tasks
    .filter((t) => isShownOn(t, date, today))
    .sort((a, b) => (a.date ?? '9999-99').localeCompare(b.date ?? '9999-99') || a.createdAt - b.createdAt)
}

/** Poruka kad obaveza nakon izmjene više nije na prikazanom danu. */
export const movedMessage = (task: Dated, today: DateStr) =>
  task.date ? `Obaveza je sada na danu ${formatShort(task.date, today)}` : 'Obaveza bez datuma vidi se na današnjem danu'
