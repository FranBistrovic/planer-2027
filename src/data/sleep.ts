import type { DateStr } from '../domain/dates'
import { db } from './db'
import type { Sleep } from './types'

/** `date` je dan buđenja; po danu postoji jedan zapis. */
export const saveSleep = (sleep: Pick<Sleep, 'date' | 'bedTime' | 'wakeTime'>) =>
  db.sleep.put({ ...sleep, updatedAt: Date.now() })

export const deleteSleep = (date: DateStr) => db.sleep.delete(date)
