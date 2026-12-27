import type { DateStr } from '../domain/dates'
import { isWebUrl, tripError } from '../domain/wishes'
import { db } from './db'
import { useLive } from './live'
import type { PaidTrip, StoredImage, Undo, Wish } from './types'

export type WishFields = Pick<Wish, 'kind' | 'title' | 'note' | 'url' | 'priceCents' | 'shade' | 'fulfilledDate'>

const inOne = <T>(work: () => Promise<T>): Promise<T> => db.transaction('rw', [db.wishes, db.wishImages], work)

const isCents = (value: number) => Number.isInteger(value) && value >= 0

/** Prazna polja se ne spremaju. */
const filled = <T extends object>(fields: T) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as T

const putWish = (wish: Wish) => db.wishes.put(filled({ ...wish, updatedAt: Date.now() }))

async function getWish(id: string): Promise<Wish> {
  const wish = await db.wishes.get(id)
  if (!wish) throw new Error('Želja više ne postoji')
  return wish
}

export const useWishes = () => useLive('zelje', () => db.wishes.toArray())

/** Čita bazu, a ne zadnji zapamćeni popis. */
export const wishExists = async (id: string) => !!(await db.wishes.get(id))

/** Zasebno od želja, da se slike ne čitaju ponovno pri svakoj njihovoj promjeni. */
export const useWishImages = () => useLive('slike-zelja', async () => new Map((await db.wishImages.toArray()).map((i) => [i.wishId, i])))

/** Nova želja ili izmjena postojeće. `image`: nova slika, `null` je uklanja, a bez polja ostaje kakva jest. */
export async function saveWish(id: string | undefined, fields: WishFields, image?: StoredImage | null): Promise<void> {
  if (!fields.title.trim()) throw new Error('Želja mora imati naslov')
  if (fields.url !== undefined && !isWebUrl(fields.url)) throw new Error('Poveznica mora biti http ili https')
  if (fields.priceCents !== undefined && !isCents(fields.priceCents)) throw new Error('Cijena mora biti cijeli broj centi')
  await inOne(async () => {
    const now = Date.now()
    const old = id === undefined ? undefined : await getWish(id)
    const wish: Wish = { id: crypto.randomUUID(), createdAt: now, updatedAt: now, ...old, ...fields }
    await putWish(wish)
    if (image) await db.wishImages.put({ ...image, wishId: wish.id, updatedAt: now })
    if (image === null) await db.wishImages.delete(wish.id)
  })
}

/** Briše želju zajedno sa slikom. */
export function deleteWish(id: string): Promise<Undo> {
  return inOne(async () => {
    const wish = await getWish(id)
    const image = await db.wishImages.get(id)
    await db.wishes.delete(id)
    await db.wishImages.delete(id)
    return () => inOne(async () => {
      await putWish(wish)
      if (image) await db.wishImages.put(image)
    })
  })
}

/** Označava želju ostvarenom na zadani dan, a bez datuma uklanja oznaku. */
export function setFulfilled(id: string, date: DateStr | undefined): Promise<Undo> {
  return inOne(async () => {
    const wish = await getWish(id)
    await putWish({ ...wish, fulfilledDate: date })
    return () => inOne(async () => { await putWish({ ...(await getWish(id)), fulfilledDate: wish.fulfilledDate }) })
  })
}

/** Sprema podatke o uplaćenom putovanju, a bez njih uklanja oznaku. Cijena želje ostaje ista. */
export async function setPaid(id: string, paid: PaidTrip | undefined): Promise<Undo> {
  if (paid?.cents !== undefined && !isCents(paid.cents)) throw new Error('Cijena mora biti cijeli broj centi')
  const problem = paid && tripError(paid)
  if (problem) throw new Error(problem)
  return inOne(async () => {
    const wish = await getWish(id)
    if (paid && wish.kind !== 'travel') throw new Error('Uplaćeno može biti samo putovanje')
    await putWish({ ...wish, paid: paid && filled(paid) })
    return () => inOne(async () => { await putWish({ ...(await getWish(id)), paid: wish.paid }) })
  })
}
