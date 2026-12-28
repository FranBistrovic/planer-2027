import { isSeasonTaken, MAX_SEASON } from '../domain/cinema'
import { db } from './db'
import { useLive } from './live'
import type { Season, StoredImage, Undo, Watched } from './types'

export type SeasonFields = Omit<Season, 'id'>

export interface WatchedFields extends Pick<Watched, 'kind' | 'title' | 'place' | 'alone' | 'companions' | 'shade'> {
  /** Datum i ocjena filma, odnosno prve sezone serije. Postojeće sezone ne mijenja. */
  viewing: SeasonFields
  /** Samo uz novi zapis; inače ostaje kakav jest. */
  impression?: string
}

const inOne = <T>(work: () => Promise<T>): Promise<T> => db.transaction('rw', [db.watched, db.posters], work)

/** Prazna polja se ne spremaju. */
const filled = <T extends object>(fields: T) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as T

const isRating = (rating: number | undefined) => rating === undefined || (Number.isInteger(rating) && rating >= 1 && rating <= 5)

async function putWatched(item: Watched) {
  const { seasons } = item
  if (!item.title.trim()) throw new Error('Naslov je obavezan')
  if (!isRating(item.rating) || seasons?.some((s) => !isRating(s.rating))) throw new Error('Ocjena mora biti od 1 do 5')
  if ((item.kind === 'series') !== !!seasons?.length) throw new Error('Sezone ima samo serija, i to barem jednu')
  for (const { id, number } of seasons ?? []) {
    if (number !== undefined && !(Number.isInteger(number) && number >= 1 && number <= MAX_SEASON)) throw new Error('Neispravan broj sezone')
    if (isSeasonTaken(seasons!, number, id)) throw new Error('Sezona je već upisana')
  }
  await db.watched.put(filled({ ...item, seasons: seasons?.map(filled), updatedAt: Date.now() }))
}

async function getWatched(id: string): Promise<Watched> {
  const item = await db.watched.get(id)
  if (!item) throw new Error('Zapis više ne postoji')
  return item
}

export const useWatched = () => useLive('kino', () => db.watched.toArray())

/** Zasebno od zapisa, da se slike ne čitaju ponovno pri svakoj njihovoj promjeni. */
export const usePosters = () => useLive('plakati', async () => new Map((await db.posters.toArray()).map((p) => [p.watchedId, p])))

/** Novi zapis ili izmjena postojećeg. `poster`: nova slika, `null` je uklanja, a bez polja ostaje kakva jest. */
export async function saveWatched(id: string | undefined, { viewing, alone, companions, ...fields }: WatchedFields, poster?: StoredImage | null): Promise<void> {
  await inOne(async () => {
    const now = Date.now()
    const old = id === undefined ? undefined : await getWatched(id)
    const film = fields.kind === 'film'
    if (film && old?.seasons && old.seasons.length > 1) throw new Error('Serija s više sezona ne može postati film')
    const item: Watched = {
      id: crypto.randomUUID(), createdAt: now, updatedAt: now, ...old, ...fields,
      companions: companions?.length ? companions : undefined,
      alone: (alone && !companions?.length) || undefined,
      watchedDate: film ? viewing.watchedDate : undefined,
      rating: film ? viewing.rating : undefined,
      seasons: film ? undefined : old?.seasons ?? [{ id: crypto.randomUUID(), ...viewing }],
    }
    await putWatched(item)
    if (poster) await db.posters.put({ ...poster, watchedId: item.id, updatedAt: now })
    if (poster === null) await db.posters.delete(item.id)
  })
}

/** Briše zapis zajedno s plakatom. */
export function deleteWatched(id: string): Promise<Undo> {
  return inOne(async () => {
    const item = await getWatched(id)
    const poster = await db.posters.get(id)
    await db.watched.delete(id)
    await db.posters.delete(id)
    return () => inOne(async () => {
      await putWatched(item)
      if (poster) await db.posters.put(poster)
    })
  })
}

/** Mijenja samo zadana polja, nad zapisom kakav je u tom trenutku u bazi. */
const edit = (id: string, change: (item: Watched) => Partial<Watched>) =>
  inOne(async () => {
    const item = await getWatched(id)
    await putWatched({ ...item, ...change(item) })
  })

export const setFilmRating = (id: string, rating: number | undefined) => edit(id, () => ({ rating }))

export const setWatchedImpression = (id: string, text: string) => edit(id, () => ({ impression: text.trim() ? text : undefined }))

export const addSeason = (id: string, season: SeasonFields) =>
  edit(id, ({ seasons = [] }) => ({ seasons: [...seasons, { ...season, id: crypto.randomUUID() }] }))

export const updateSeason = (id: string, seasonId: string, season: SeasonFields) =>
  edit(id, ({ seasons = [] }) => ({ seasons: seasons.map((s) => (s.id === seasonId ? { ...season, id: seasonId } : s)) }))

/** Zadnja preostala sezona briše se samo zajedno sa serijom. */
export async function deleteSeason(id: string, seasonId: string): Promise<Undo> {
  let removed: Season[] = []
  await edit(id, ({ seasons = [] }) => {
    removed = seasons.filter((s) => s.id === seasonId)
    return { seasons: seasons.filter((s) => s.id !== seasonId) }
  })
  return () => edit(id, ({ seasons = [] }) => ({ seasons: [...seasons, ...removed] }))
}
