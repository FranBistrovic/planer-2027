import { db } from './db'
import type { Category } from './types'

export async function listCategories() {
  const categories = await db.categories.toArray()
  return categories.sort((a, b) => a.order - b.order)
}

/** Nova kategorija ide na kraj popisa. Vraća njezin ID. */
export function addCategory(fields: Pick<Category, 'name' | 'icon' | 'shade'>): Promise<string> {
  return db.transaction('rw', db.categories, async () => {
    const order = Math.max(-1, ...(await db.categories.toArray()).map((c) => c.order)) + 1
    return db.categories.add({ ...fields, id: crypto.randomUUID(), order, isTraining: false, updatedAt: Date.now() })
  })
}
