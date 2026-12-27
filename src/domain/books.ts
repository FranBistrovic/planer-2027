import type { Book, BookPages } from '../data/types'
import { countOf } from './numbers'

export const sumPages = (entries: Pick<BookPages, 'pages'>[]) => entries.reduce((sum, e) => sum + e.pages, 0)

/** Gornja granica u poljima za broj stranica; štiti od pogrešnog upisa. */
export const MAX_PAGES = 99_999

/** Jesu li unesene sve stranice. Bez ukupnog broja to se ne zna. */
export const isComplete = (book: Pick<Book, 'totalPages'>, read: number) => !!book.totalPages && read >= book.totalPages

/** Koliko se stranica još može dodati. */
export const pagesLeft = (book: Pick<Book, 'totalPages'>, read: number) => (book.totalPages ? Math.max(0, book.totalPages - read) : Infinity)

/** Postotak se zaokružuje prema dolje, pa je 100 % tek kad je sve pročitano. */
export const percentRead = (totalPages: number, read: number) => Math.min(100, Math.floor((read / totalPages) * 100))

export const booksCount = (n: number) => countOf(n, 'knjiga', 'knjige', 'knjiga')
export const pagesCount = (n: number) => countOf(n, 'stranica', 'stranice', 'stranica')

/** Bez velikih slova i dijakritika; đ se ne rastavlja samo. */
const plain = (text: string) => text.toLowerCase().replaceAll('đ', 'd').normalize('NFD').replace(/\p{M}/gu, '')

/** Svaka riječ upita mora biti u naslovu ili autoru. */
export function matchesBook({ title, author = '' }: Pick<Book, 'title' | 'author'>, query: string): boolean {
  const text = plain(`${title} ${author}`)
  return plain(query).split(/\s+/).every((word) => text.includes(word))
}

const byTitle = (a: Book, b: Book) => a.title.localeCompare(b.title, 'hr')
/** Najnovije prvo, a bez datuma na kraju. */
const byDate = (a: Book, b: Book) => (b.finishedDate ?? '').localeCompare(a.finishedDate ?? '') || byTitle(a, b)

/** Najviša ocjena prva, a bez ocjene na kraju. */
export const sortByRating = (books: Book[]) => [...books].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byDate(a, b))

const yearOf = (book: Book) => book.finishedDate?.split('-')[0]

/** Polica po godinama završetka, najnovija prva; knjige bez datuma su zadnja skupina, bez godine. */
export function shelfByYear(books: Book[]): { year: string | undefined; books: Book[] }[] {
  const groups = new Map<string | undefined, Book[]>()
  for (const book of [...books].sort(byDate)) {
    const year = yearOf(book)
    groups.set(year, [...(groups.get(year) ?? []), book])
  }
  return [...groups].map(([year, books]) => ({ year, books }))
}

/** Pročitane knjige s datumom završetka u toj godini. */
export const finishedInYear = (books: Book[], year: string) => books.filter((b) => b.status === 'read' && yearOf(b) === year).length

/** Crtež generiranih korica određen je naslovom, pa je uvijek isti. */
export const coverArt = (title: string, count: number) =>
  [...title].reduce((hash, char) => (hash * 31 + char.codePointAt(0)!) >>> 0, 7) % count
