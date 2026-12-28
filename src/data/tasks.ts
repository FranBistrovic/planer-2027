import type { DateStr } from '../domain/dates'
import { isShownOn } from '../domain/tasks'
import { db } from './db'
import type { Task } from './types'

export type TaskFields = Pick<Task, 'title' | 'categoryId' | 'date' | 'time' | 'note'>

export const listTasksForDay = (date: DateStr, today: DateStr) =>
  db.tasks.filter((t) => isShownOn(t, date, today)).toArray()

export function addTask(fields: TaskFields): Promise<string> {
  const now = Date.now()
  return db.tasks.add(withValidTime({ ...fields, id: crypto.randomUUID(), createdAt: now, updatedAt: now }))
}

/** Polje s vrijednošću `undefined` briše se iz zapisa. */
export function updateTask(id: string, changes: Partial<TaskFields & Pick<Task, 'doneDate'>>): Promise<void> {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(id)
    if (task) await db.tasks.put(withValidTime({ ...task, ...changes, updatedAt: Date.now() }))
  })
}

export const deleteTask = (id: string) => db.tasks.delete(id)

/** Vraća upravo obrisanu obavezu, sa svim poljima i istim ID-em. */
export const restoreTask = (task: Task) => db.tasks.put({ ...task, updatedAt: Date.now() })

/** Vrijeme postoji samo uz datum. Prazna polja se ne spremaju. */
export function withValidTime(task: Task): Task {
  const valid = task.date ? task : { ...task, time: undefined }
  return Object.fromEntries(Object.entries(valid).filter(([, value]) => value !== undefined)) as unknown as Task
}
