import type { DateStr } from '../domain/dates'
import { growOrchard } from '../domain/orchard'
import { streakOf } from '../domain/streak'
import { db } from './db'
import { useLive } from './live'

async function loadOrchard(from: DateStr, to: DateStr) {
  const [sleep, drinks, steps, goals] = await Promise.all([
    db.sleep.where('date').between(from, to, true, true).toArray(),
    db.drinks.where('date').between(from, to, true, true).toArray(),
    db.steps.where('date').between(from, to, true, true).toArray(),
    db.goals.toArray(),
  ])
  return growOrchard({ sleep, drinks, steps, goals })
}

/** `period` je "YYYY-MM" ili "YYYY"; tekstualna usporedba obuhvaća cijelo razdoblje. */
export const useOrchard = (period: string) =>
  useLive(`vocnjak ${period}`, async () => ({ period, grown: await loadOrchard(`${period}-`, `${period}-~`) }))

/** Niz do današnjeg dana, izračunat iz svih dosadašnjih unosa. */
export const useStreak = (today: DateStr) =>
  useLive(`niz ${today}`, async () => streakOf(await loadOrchard('', today), today))
