import type { DateStr } from '../domain/dates'
import { isWebUrl } from '../domain/wishes'
import { db } from './db'
import { useLive } from './live'
import type { StoredImage, Undo, Wish } from './types'

export type WishFields = Pick<Wish, 'kind' | 'title' | 'note' | 'url' | 'priceCents' | 'shade' | 'fulfilledDate'>

const inOne = <T>(work: () => Promise<T>): Promise<T> => db.transaction('rw', [db.wishes, db.wishImages], work)

/** Prazna polja se ne spremaju. */
const putWish = (wish: Wish) =>
  db.wishes.put(Object.fromEntries(Object.entries({ ...wish, updatedAt: Date.now() }).filter(([, value]) => value !== undefined)) as unknown as Wish)

async function getWish(id: string): Promise<Wish> {
  const wish = await db.wishes.get(id)
  if (!wish) throw new Error('Želja više ne postoji')
  return wish
}

export const useWishes = () => useLive('zelje', () => db.wishes.toArray())

/** Zasebno od želja, da se slike ne čitaju ponovno pri svakoj njihovoj promjeni. */
export const useWishImages = () => useLive('slike-zelja', async () => new Map((await db.wishImages.toArray()).map((i) => [i.wishId, i])))

/** Nova želja ili izmjena postojeće. `image`: nova slika, `null` je uklanja, a bez polja ostaje kakva jest. */
export async function saveWish(id: string | undefined, fields: WishFields, image?: StoredImage | null): Promise<void> {
  if (!fields.title.trim()) throw new Error('Želja mora imati naslov')
  if (fields.url !== undefined && !isWebUrl(fields.url)) throw new Error('Poveznica mora biti http ili https')
  if (fields.priceCents !== undefined && (!Number.isInteger(fields.priceCents) || fields.priceCents < 0)) throw new Error('Cijena mora biti cijeli broj centi')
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
