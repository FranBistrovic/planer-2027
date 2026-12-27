import type { DateStr } from '../domain/dates'
import { MAX_STEPS } from '../domain/steps'
import { db } from './db'
import type { Steps } from './types'

/** Ukupan broj za dan; novi upis zamjenjuje prethodni. */
export async function saveSteps(date: DateStr, count: number): Promise<void> {
  if (!Number.isInteger(count) || count < 0 || count > MAX_STEPS) throw new RangeError('Neispravan broj koraka')
  await db.steps.put({ date, count, updatedAt: Date.now() })
}

export const deleteSteps = (date: DateStr) => db.steps.delete(date)

export const restoreSteps = (steps: Steps) => db.steps.put({ ...steps, updatedAt: Date.now() })
