import { db } from './db'
import { useLive } from './live'
import type { Category, Undo } from './types'

export type CategoryFields = Pick<Category, 'name' | 'icon' | 'shade'>

export async function listCategories() {
  const categories = await db.categories.toArray()
  return categories.sort((a, b) => a.order - b.order)
}

export const useCategories = () => useLive('kategorije', listCategories)

/** O kategorijama Trening i Faks ovise "Odrađeno" i ekran Faks, pa se ne mogu obrisati. */
export const isPermanent = (category: Category) => category.isTraining || !!category.isStudy

/** Broj obaveza i događaja u kategoriji; niz je jedan događaj. */
export const countItems = async (categoryId: string) =>
  (await db.tasks.where({ categoryId }).count()) + (await db.events.where({ categoryId }).count())

/** Briše kategoriju. Ako ima obaveza ili događaja, traži zamjensku i seli ih u nju. */
export function deleteCategory(id: string, replacementId?: string): Promise<Undo> {
  const inOne = <T>(work: () => Promise<T>) => db.transaction('rw', db.categories, db.tasks, db.events, work)
  return inOne(async () => {
    const category = await db.categories.get(id)
    if (!category) throw new Error('Kategorija više ne postoji')
    if (isPermanent(category)) throw new Error('Ova se kategorija ne može obrisati')
    const tasks = await db.tasks.where({ categoryId: id }).primaryKeys()
    const events = await db.events.where({ categoryId: id }).primaryKeys()
    if (tasks.length || events.length) {
      if (!replacementId || id === replacementId || !(await db.categories.get(replacementId))) throw new Error('Nema zamjenske kategorije')
      const moved = { categoryId: replacementId, updatedAt: Date.now() }
      await db.tasks.where({ categoryId: id }).modify(moved)
      await db.events.where({ categoryId: id }).modify(moved)
    }
    await db.categories.delete(id)
    return () => inOne(async () => {
      await db.categories.put(category)
      // Stavka koja je u međuvremenu dobila treću kategoriju ostaje u njoj.
      const back = { categoryId: id, updatedAt: Date.now() }
      await db.tasks.where('id').anyOf(tasks).and((t) => t.categoryId === replacementId).modify(back)
      await db.events.where('id').anyOf(events).and((e) => e.categoryId === replacementId).modify(back)
    })
  })
}

/** Oznake Trening i Faks ostaju i nakon promjene naziva. */
export async function updateCategory(id: string, fields: CategoryFields): Promise<void> {
  if (!(await db.categories.update(id, { ...fields, updatedAt: Date.now() }))) throw new Error('Kategorija više ne postoji')
}

/** Nova kategorija ide na kraj popisa. Vraća njezin ID. */
export function addCategory(fields: CategoryFields): Promise<string> {
  return db.transaction('rw', db.categories, async () => {
    const order = Math.max(-1, ...(await db.categories.toArray()).map((c) => c.order)) + 1
    return db.categories.add({ ...fields, id: crypto.randomUUID(), order, isTraining: false, updatedAt: Date.now() })
  })
}
