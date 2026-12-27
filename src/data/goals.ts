import { addDays, today } from '../domain/dates'
import { goalsOn, stageOf, type GoalValues } from '../domain/orchard'
import { db } from './db'

/**
 * Novi ciljevi vrijede od danas, a ako je današnje stablo već naraslo, od sutra.
 * Raniji zapisi ostaju, pa se stabla prošlih dana ne mijenjaju.
 */
export function saveGoals(values: GoalValues): Promise<void> {
  return db.transaction('rw', db.goals, db.sleep, db.drinks, db.steps, async () => {
    const date = today()
    const [goals, sleep, drinks, steps] = await Promise.all([
      db.goals.toArray(), db.sleep.get(date), db.drinks.where({ date }).toArray(), db.steps.get(date),
    ])
    const from = stageOf({ sleep, drinks, steps }, goalsOn(goals, date)) === 3 ? addDays(date, 1) : date
    // Promjena koja je tek trebala početi zamijenjena je ovom.
    await db.goals.where('from').above(from).delete()
    await db.goals.put({ ...values, from, updatedAt: Date.now() })
  })
}
