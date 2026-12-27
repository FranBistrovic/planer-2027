import type { DateStr } from '../domain/dates'
import { db } from './db'

export const listDrinks = (date: DateStr) => db.drinks.where({ date }).sortBy('createdAt')

export function addDrink(date: DateStr, ml: number): Promise<string> {
  return db.transaction('rw', db.drinks, async () => {
    const now = Date.now()
    // Uvijek veće od prethodnog, da "Poništi" pouzdano nađe zadnji unos.
    const createdAt = Math.max(now, ((await listDrinks(date)).at(-1)?.createdAt ?? 0) + 1)
    return db.drinks.add({ id: crypto.randomUUID(), date, ml, createdAt, updatedAt: now })
  })
}

export function undoLastDrink(date: DateStr): Promise<void> {
  return db.transaction('rw', db.drinks, async () => {
    const last = (await listDrinks(date)).at(-1)
    if (last) await db.drinks.delete(last.id)
  })
}
