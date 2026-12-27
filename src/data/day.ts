import type { DateStr } from '../domain/dates'
import { goalsOn } from '../domain/orchard'
import { tripsOf } from '../domain/wishes'
import { listCategories } from './categories'
import { db } from './db'
import { listDrinks } from './drinks'
import { listEventsForDay, listTrained } from './events'
import { useLive } from './live'
import { loadDayMedications } from './medications'
import { listTasksForDay } from './tasks'
import { listWorkouts } from './workouts'

/** Sve što prikazuju Početna i Self care, učitano odjednom da se dijelovi ne pojavljuju jedan po jedan. */
async function loadDay(date: DateStr, today: DateStr) {
  const [settings, categories, tasks, events, sleep, drinks, workouts, note, medications, medicationCount, steps, mood, goals, wishes] = await Promise.all([
    db.settings.get('settings'),
    listCategories(),
    listTasksForDay(date, today),
    listEventsForDay(date),
    db.sleep.get(date),
    listDrinks(date),
    listWorkouts(date),
    db.dayNotes.get(date),
    loadDayMedications(date, today),
    db.medications.count(),
    db.steps.get(date),
    db.moods.get(date),
    db.goals.toArray(),
    db.wishes.toArray(),
  ])
  const trained = await listTrained(events.map((o) => o.event.id))
  return {
    date,
    today,
    name: settings?.name,
    goals: goalsOn(goals, date),
    categories,
    tasks,
    events,
    /** Uplaćena putovanja koja obuhvaćaju dan. */
    trips: tripsOf(wishes).filter((t) => t.start <= date && t.end >= date),
    /** Pojavljivanja za koja je trening već zapisan. */
    trained,
    sleep,
    drinks,
    workouts,
    note: note?.text ?? '',
    medications,
    /** Ima li uopće dodanih lijekova, i onih kojih taj dan nema u rasporedu. */
    anyMedication: medicationCount > 0,
    steps,
    mood,
  }
}

export type DayData = Awaited<ReturnType<typeof loadDay>>

export const useDay = (date: DateStr, today: DateStr) => useLive(`dan ${date} ${today}`, () => loadDay(date, today))
