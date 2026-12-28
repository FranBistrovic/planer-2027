import type { Season, Watched } from '../data/types'
import { matchesText, plain } from './search'

/** Najnovije gledano prvo, a bez datuma na kraju. */
const byDate = (a: { watchedDate?: string }, b: { watchedDate?: string }) => (b.watchedDate ?? '').localeCompare(a.watchedDate ?? '')

/** Zadnja gledana sezona prva; uz isti datum ili bez njega prvi je veći broj. */
export const sortSeasons = (seasons: Season[]) => [...seasons].sort((a, b) => byDate(a, b) || (b.number ?? 0) - (a.number ?? 0))

/** Ono što pokazuje plakat: kod serije broj, datum i ocjena zadnje gledane sezone. */
export function latest(item: Watched): { season?: number; watchedDate?: string; rating?: number } {
  if (!item.seasons) return { watchedDate: item.watchedDate, rating: item.rating }
  const { number: season, watchedDate, rating } = sortSeasons(item.seasons)[0]
  return { season, watchedDate, rating }
}

export const sortWatched = (items: Watched[]) => [...items].sort((a, b) => byDate(latest(a), latest(b)) || b.createdAt - a.createdAt)

/** Zbirka po godinama, najnovija prva; bez datuma je zadnja skupina, bez godine. */
export function watchedByYear(items: Watched[]): { year: string | undefined; items: Watched[] }[] {
  const groups = new Map<string | undefined, Watched[]>()
  for (const item of sortWatched(items)) {
    const year = latest(item).watchedDate?.split('-')[0]
    groups.set(year, [...(groups.get(year) ?? []), item])
  }
  return [...groups].map(([year, items]) => ({ year, items }))
}

/** Filmovi i serije gledani te godine; serija se broji jednom, koliko god sezona bilo. */
export const watchedInYear = (items: Watched[], year: string) =>
  items.filter((item) => (item.seasons ?? [item]).some((s) => s.watchedDate?.split('-')[0] === year)).length

/** Pretraga gleda naslov i imena. */
export const matchesWatched = ({ title, companions = [] }: Watched, query: string) => matchesText([title, ...companions].join(' '), query)

export const sameText = (a: string, b: string) => plain(a.trim()) === plain(b.trim())

/** Ranije upisana imena, zadnja prva i svako jednom. */
export function knownNames(items: Watched[]): string[] {
  const names = new Map<string, string>()
  for (const name of sortWatched(items).flatMap((w) => w.companions ?? [])) if (!names.has(plain(name))) names.set(plain(name), name)
  return [...names.values()]
}

/** Dodaje upisano ime. Već poznato ime zadržava prijašnji zapis, a isto se ne dodaje dvaput. */
export function addName(names: string[], typed: string, known: string[]): string[] {
  const name = typed.trim()
  if (!name || names.some((n) => sameText(n, name))) return names
  return [...names, known.find((n) => sameText(n, name)) ?? name]
}

export const seasonName = ({ number }: Pick<Season, 'number'>) => (number ? `${number}. sezona` : 'Bez broja sezone')

/** Dvije sezone ne mogu imati isti broj, a bez broja može biti samo jedna. */
export const isSeasonTaken = (seasons: Season[], number: number | undefined, exceptId?: string) =>
  seasons.some((s) => s.id !== exceptId && s.number === number)

export const MAX_SEASON = 99
