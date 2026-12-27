import type { DateStr } from '../domain/dates'
import { db } from './db'
import type { Workout } from './types'

export type WorkoutFields = Pick<Workout, 'type' | 'durationMin' | 'intensity' | 'note'>

export const listWorkouts = (date: DateStr) => db.workouts.where({ date }).sortBy('createdAt')

export function addWorkout(date: DateStr, fields: WorkoutFields): Promise<string> {
  const now = Date.now()
  return db.workouts.add({ ...fields, id: crypto.randomUUID(), date, createdAt: now, updatedAt: now })
}

export const updateWorkout = (id: string, fields: WorkoutFields) =>
  db.workouts.update(id, { ...fields, updatedAt: Date.now() })

export const deleteWorkout = (id: string) => db.workouts.delete(id)
