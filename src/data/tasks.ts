import type { DateStr } from '../domain/dates'
import { tasksForDay } from '../domain/tasks'
import { db } from './db'
import type { Task } from './types'

export type TaskFields = Pick<Task, 'title' | 'categoryId' | 'date' | 'note'>

export const listTasksForDay = async (date: DateStr, today: DateStr) =>
  tasksForDay(await db.tasks.toArray(), date, today)

export function addTask(fields: TaskFields): Promise<string> {
  const now = Date.now()
  return db.tasks.add({ ...fields, id: crypto.randomUUID(), createdAt: now, updatedAt: now })
}

/** Polje s vrijednošću `undefined` briše se iz zapisa. */
export const updateTask = (id: string, changes: Partial<TaskFields & Pick<Task, 'doneDate'>>) =>
  db.tasks.update(id, { ...changes, updatedAt: Date.now() })

export const deleteTask = (id: string) => db.tasks.delete(id)
