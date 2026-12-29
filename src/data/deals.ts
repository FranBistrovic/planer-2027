import type { DateStr } from '../domain/dates'
import { db } from './db'
import { useLive } from './live'
import type { Deal, Undo } from './types'

export type DealFields = Pick<Deal, 'kind' | 'title' | 'person' | 'dueDate' | 'note'>

export const useDeals = () => useLive('dogovori', () => db.deals.toArray())

const inOne = <T>(work: () => Promise<T>): Promise<T> => db.transaction('rw', db.deals, work)

/** Prazna polja se ne spremaju. */
const putDeal = (deal: Deal) => db.deals.put(
  Object.fromEntries(Object.entries({ ...deal, updatedAt: Date.now() }).filter(([, value]) => value !== undefined && value !== '')) as unknown as Deal)

async function getDeal(id: string): Promise<Deal> {
  const deal = await db.deals.get(id)
  if (!deal) throw new Error('Dogovor više ne postoji')
  return deal
}

/** Novi dogovor ili izmjena postojećeg. */
export async function saveDeal(id: string | undefined, fields: DealFields): Promise<Undo> {
  if (!fields.title.trim()) throw new Error('Dogovor mora imati naslov')
  return inOne(async () => {
    const old = id === undefined ? undefined : await getDeal(id)
    const deal: Deal = { id: crypto.randomUUID(), createdAt: Date.now(), updatedAt: 0, ...old, ...fields }
    await putDeal(deal)
    return async () => { await (old ? putDeal(old) : db.deals.delete(deal.id)) }
  })
}

/** Označava dogovor ispunjenim na zadani dan, a bez datuma ga vraća među ostale. */
export const setDealDone = (id: string, doneDate: DateStr | undefined): Promise<Undo> => inOne(async () => {
  const deal = await getDeal(id)
  await putDeal({ ...deal, doneDate })
  return () => inOne(async () => { await putDeal({ ...(await getDeal(id)), doneDate: deal.doneDate }) })
})

export const deleteDeal = (id: string): Promise<Undo> => inOne(async () => {
  const deal = await getDeal(id)
  await db.deals.delete(id)
  return async () => { await putDeal(deal) }
})
