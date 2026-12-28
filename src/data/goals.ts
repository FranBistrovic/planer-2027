import { addDays, today, type DateStr } from '../domain/dates'
import { goalsOn, stageOf, type GoalValues } from '../domain/orchard'
import { db } from './db'
import { defaultGoals } from './defaults'
import { useLive } from './live'
import type { Goals } from './types'

const KEYS = ['sleepGoalMin', 'waterGoalMl', 'stepGoal'] as const

/** Zadnji upisani ciljevi, i kad počinju tek sutra. */
export const useLastGoals = () => useLive('ciljevi', async () => (await db.goals.orderBy('from').last()) ?? defaultGoals(0))

/**
 * Novi ciljevi vrijede od danas, a ako je današnje stablo već naraslo, od sutra.
 * Raniji zapisi ostaju, pa se stabla prošlih dana ne mijenjaju. Vraća prvi dan novih ciljeva.
 */
export function saveGoals(values: GoalValues): Promise<DateStr> {
  return db.transaction('rw', db.goals, db.sleep, db.drinks, db.steps, async () => {
    const date = today()
    const [goals, sleep, drinks, steps] = await Promise.all([
      db.goals.toArray(), db.sleep.get(date), db.drinks.where({ date }).toArray(), db.steps.get(date),
    ])
    // Spremanje bez izmjene ne mijenja ništa.
    const last = goals.reduce<Goals | undefined>((a, b) => (a && a.from > b.from ? a : b), undefined)
    if (last && last.from <= date && KEYS.every((key) => last[key] === values[key])) return last.from
    const from = stageOf({ sleep, drinks, steps }, goalsOn(goals, date)) === 3 ? addDays(date, 1) : date
    // Promjena koja je tek trebala početi zamijenjena je ovom.
    await db.goals.where('from').above(from).delete()
    await db.goals.put({ ...values, from, updatedAt: Date.now() })
    return from
  })
}
