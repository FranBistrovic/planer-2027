import { addDays, type DateStr } from '../domain/dates'
import type { WeekRecords } from '../domain/week'
import { db } from './db'
import { useLive } from './live'

async function loadWeek(monday: DateStr): Promise<WeekRecords> {
  const sunday = addDays(monday, 6)
  const [sleep, drinks, workouts, goals, medications, plans, intakes] = await Promise.all([
    db.sleep.where('date').between(monday, sunday, true, true).toArray(),
    db.drinks.where('date').between(monday, sunday, true, true).toArray(),
    db.workouts.where('date').between(monday, sunday, true, true).toArray(),
    db.goals.toArray(),
    db.medications.toArray(),
    db.medicationPlans.toArray(),
    db.medicationIntakes.where('date').between(monday, sunday, true, true).toArray(),
  ])
  return { monday, sleep, drinks, workouts, goals, medications, plans, intakes }
}

export const useWeek = (monday: DateStr) => useLive(`tjedan ${monday}`, () => loadWeek(monday))
