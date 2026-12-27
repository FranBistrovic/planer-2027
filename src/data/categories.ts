import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

export async function listCategories() {
  const categories = await db.categories.toArray()
  return categories.sort((a, b) => a.order - b.order)
}

/** `undefined` dok se podaci učitavaju. */
export const useCategories = () => useLiveQuery(listCategories)
