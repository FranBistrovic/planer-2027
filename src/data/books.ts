import type { DateStr } from '../domain/dates'
import { isComplete, sumPages } from '../domain/books'
import { db } from './db'
import { useLive } from './live'
import type { Book, BookPages, Cover } from './types'

export type BookFields = Pick<Book, 'title' | 'author' | 'status' | 'totalPages' | 'finishedDate' | 'coverShade'>
export type CoverImage = Pick<Cover, 'data' | 'mime'>
/** Vraća točno ono što je promjena zamijenila, a ne i ono što je upisano poslije nje. */
export type Undo = () => Promise<void>

const tables = [db.books, db.bookPages, db.covers]
const inOne = <T>(work: () => Promise<T>): Promise<T> => db.transaction('rw', tables, work)

/** Prazna polja se ne spremaju, a datum završetka postoji samo uz pročitanu knjigu. */
function clean(book: Book): Book {
  const valid = book.status === 'read' ? book : { ...book, finishedDate: undefined }
  return Object.fromEntries(Object.entries(valid).filter(([, value]) => value !== undefined)) as unknown as Book
}

const putBook = (book: Book) => db.books.put(clean({ ...book, updatedAt: Date.now() }))

async function getBook(id: string): Promise<Book> {
  const book = await db.books.get(id)
  if (!book) throw new Error('Knjiga više ne postoji')
  return book
}

const entriesOf = (bookId: string) => db.bookPages.where('bookId').equals(bookId).toArray()
const readPages = async (bookId: string) => sumPages(await entriesOf(bookId))

/** Sve knjige i svi unosi stranica. */
export const useLibrary = () =>
  useLive('knjiznica', async () => ({ books: await db.books.toArray(), pages: await db.bookPages.toArray() }))

/** Zasebno od knjiga, da se slike ne čitaju ponovno pri svakoj njihovoj promjeni. */
export const useCovers = () => useLive('korice', async () => new Map((await db.covers.toArray()).map((c) => [c.bookId, c])))

/**
 * Nova knjiga ili izmjena postojeće. `cover`: nova slika, `null` je uklanja, a bez
 * polja ostaje kakva jest. Vraća spremljenu knjigu.
 */
export function saveBook(id: string | undefined, fields: BookFields, today: DateStr, cover?: CoverImage | null): Promise<Book> {
  return inOne(async () => {
    const now = Date.now()
    const old = id === undefined ? undefined : await getBook(id)
    const book: Book = { id: crypto.randomUUID(), quotes: [], createdAt: now, updatedAt: now, ...old, ...fields }
    const read = old ? await readPages(old.id) : 0
    if (book.totalPages && read > book.totalPages) throw new Error('Ukupan broj stranica manji je od pročitanog')
    if (book.status === 'reading' && isComplete(book, read)) Object.assign(book, { status: 'read', finishedDate: today })
    await putBook(book)
    if (cover) await db.covers.put({ ...cover, bookId: book.id, updatedAt: now })
    if (cover === null) await db.covers.delete(book.id)
    return (await db.books.get(book.id))!
  })
}

/** Briše knjigu zajedno sa stranicama i koricama. */
export function deleteBook(id: string): Promise<Undo> {
  return inOne(async () => {
    const book = await getBook(id)
    const pages = await entriesOf(id)
    const cover = await db.covers.get(id)
    await db.books.delete(id)
    await db.bookPages.bulkDelete(pages.map((p) => p.id))
    await db.covers.delete(id)
    return () => inOne(async () => {
      await putBook(book)
      await db.bookPages.bulkPut(pages)
      if (cover) await db.covers.put(cover)
    })
  })
}

/** Dovršetak dodirom, jedini način za knjigu bez broja stranica. */
export function finishBook(id: string, today: DateStr): Promise<Undo> {
  return inOne(async () => {
    const before = await getBook(id)
    await putBook({ ...before, status: 'read', finishedDate: today })
    return () => inOne(() => restoreStatus(before))
  })
}

async function restoreStatus({ id, status, finishedDate }: Book) {
  await putBook({ ...(await getBook(id)), status, finishedDate })
}

export interface PagesResult {
  /** Kamo je unos premjestio knjigu, ako jest. */
  moved?: Book['status']
  undo: Undo
}

/**
 * Mijenja unose stranica i po potrebi premješta knjigu: kad su unesene sve stranice
 * ide na policu, a kad ispravkom prestanu biti sve, natrag u "Čitam". Ručno završena
 * knjiga ostaje na polici.
 */
function changePages(bookId: string, today: DateStr, change: () => Promise<unknown>, revert: () => Promise<unknown>): Promise<PagesResult> {
  return inOne(async () => {
    const before = await getBook(bookId)
    const was = isComplete(before, await readPages(bookId))
    await change()
    const read = await readPages(bookId)
    checkTotal(before, read)
    const is = isComplete(before, read)
    let moved: Book['status'] | undefined
    if (before.status === 'reading' && is) moved = 'read'
    if (before.status === 'read' && was && !is) moved = 'reading'
    if (moved) await putBook({ ...before, status: moved, finishedDate: moved === 'read' ? today : undefined })
    return {
      moved,
      undo: () => inOne(async () => {
        const book = await getBook(bookId)
        await revert()
        checkTotal(book, await readPages(bookId))
        if (moved) await restoreStatus(before)
      }),
    }
  })
}

function checkTotal(book: Book, read: number) {
  if (book.totalPages && read > book.totalPages) throw new Error('Unosi prelaze ukupan broj stranica')
}

function checkPages(pages: number) {
  if (!Number.isInteger(pages) || pages < 1) throw new Error('Broj stranica mora biti cijeli i pozitivan')
}

export async function addPages(bookId: string, pages: number, today: DateStr): Promise<PagesResult> {
  checkPages(pages)
  const now = Date.now()
  const id = crypto.randomUUID()
  return changePages(
    bookId, today,
    () => db.bookPages.add({ id, bookId, date: today, pages, createdAt: now, updatedAt: now }),
    () => db.bookPages.delete(id),
  )
}

export async function updatePages(entry: BookPages, changes: Pick<BookPages, 'pages' | 'date'>, today: DateStr): Promise<PagesResult> {
  checkPages(changes.pages)
  return changePages(
    entry.bookId, today,
    () => db.bookPages.put({ ...entry, ...changes, updatedAt: Date.now() }),
    () => db.bookPages.put({ ...entry, updatedAt: Date.now() }),
  )
}

export const deletePages = (entry: BookPages, today: DateStr): Promise<PagesResult> =>
  changePages(entry.bookId, today, () => db.bookPages.delete(entry.id), () => db.bookPages.put(entry))

/** Mijenja samo zadana polja, nad knjigom kakva je u tom trenutku u bazi. */
const editBook = (id: string, change: (book: Book) => Partial<Book>) =>
  inOne(async () => {
    const book = await getBook(id)
    await putBook({ ...book, ...change(book) })
  })

export const setRating = (id: string, rating: number | undefined) => editBook(id, () => ({ rating }))

export const setImpression = (id: string, text: string) => editBook(id, () => ({ impression: text.trim() ? text : undefined }))

export const addQuote = (id: string, text: string) => editBook(id, ({ quotes }) => ({ quotes: [...quotes, text] }))

export const updateQuote = (id: string, index: number, text: string) => editBook(id, ({ quotes }) => ({ quotes: quotes.map((q, i) => (i === index ? text : q)) }))

export async function deleteQuote(id: string, index: number): Promise<Undo> {
  let removed: string[] = []
  await editBook(id, ({ quotes }) => {
    removed = quotes.slice(index, index + 1)
    return { quotes: quotes.filter((_, i) => i !== index) }
  })
  return () => editBook(id, ({ quotes }) => ({ quotes: [...quotes.slice(0, index), ...removed, ...quotes.slice(index)] }))
}
