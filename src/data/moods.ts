import { addMonths, type DateStr } from '../domain/dates'
import { db } from './db'
import { useLive } from './live'
import type { Mood, MoodScore } from './types'

/** Po danu postoji jedno raspoloženje; promjena čuva rečenicu. */
export function setMood(date: DateStr, score: MoodScore): Promise<void> {
  return db.transaction('rw', db.moods, async () => {
    await db.moods.put({ ...(await db.moods.get(date)), date, score, updatedAt: Date.now() })
  })
}

/** Rečenica postoji samo uz raspoloženje; prazna se uklanja iz zapisa. */
export const setMoodText = (date: DateStr, text: string) =>
  db.moods.update(date, { text: text.trim() ? text : undefined, updatedAt: Date.now() })

export const deleteMood = (date: DateStr) => db.moods.delete(date)

export const restoreMood = (mood: Mood) => db.moods.put({ ...mood, updatedAt: Date.now() })

/** Raspoloženja mjeseca "YYYY-MM" i prethodnog, s kojim se uspoređuje. */
export const useMoods = (month: string) =>
  useLive(`raspolozenje ${month}`, async () => ({
    month,
    moods: await db.moods.where('date').between(`${addMonths(month, -1)}-`, `${month}-~`).toArray(),
  }))
