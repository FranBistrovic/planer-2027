import { db } from './db'
import type { Category } from './types'

export async function listCategories() {
  const categories = await db.categories.toArray()
  return categories.sort((a, b) => a.order - b.order)
}

/**
 * Briše kategoriju, a njezine obaveze i događaje seli u zamjensku. O kategorijama
 * Trening i Faks ovise "Odrađeno" i ekran Faks, pa se one ne mogu obrisati.
 */
export function deleteCategory(id: string, replacementId: string): Promise<void> {
  return db.transaction('rw', db.categories, db.tasks, db.events, async () => {
    const category = await db.categories.get(id)
    if (!category) return
    if (category.isTraining || category.isStudy) throw new Error('Ova se kategorija ne može obrisati')
    if (id === replacementId || !(await db.categories.get(replacementId))) throw new Error('Nema zamjenske kategorije')
    const moved = { categoryId: replacementId, updatedAt: Date.now() }
    await db.tasks.where({ categoryId: id }).modify(moved)
    await db.events.where({ categoryId: id }).modify(moved)
    await db.categories.delete(id)
  })
}

/** Nova kategorija ide na kraj popisa. Vraća njezin ID. */
export function addCategory(fields: Pick<Category, 'name' | 'icon' | 'shade'>): Promise<string> {
  return db.transaction('rw', db.categories, async () => {
    const order = Math.max(-1, ...(await db.categories.toArray()).map((c) => c.order)) + 1
    return db.categories.add({ ...fields, id: crypto.randomUUID(), order, isTraining: false, updatedAt: Date.now() })
  })
}
