import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  addPages, addQuote, deleteBook, deletePages, deleteQuote, finishBook, saveBook, setImpression, setRating, updatePages, updateQuote, type BookFields,
} from '../src/data/books'
import { db } from '../src/data/db'
import type { Book } from '../src/data/types'
import {
  booksCount, coverArt, finishedInYear, matchesBook, pagesCount, pagesLeft, percentRead, shelfByYear, sortByRating, sumPages,
} from '../src/domain/books'
import { fitInside } from '../src/ui/shrinkImage'

const DAY = '2027-01-14'
const LATER = '2027-01-20'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const add = async (fields: Partial<BookFields> = {}) =>
  (await saveBook(undefined, { title: 'Knjiga', status: 'reading', coverShade: 1, ...fields }, DAY)).id
const get = async (id: string) => (await db.books.get(id))!
const state = async (id: string) => {
  const { status, finishedDate } = await get(id)
  return [status, finishedDate, sumPages(await db.bookPages.toArray())]
}
const entry = async (pages: number) => (await db.bookPages.toArray()).find((e) => e.pages === pages)!

describe('dodavanje i uređivanje', () => {
  it('dovoljan je naslov, a prazna se polja ne spremaju', async () => {
    const book = await get(await add({ author: undefined, status: 'read' }))
    expect(Object.keys(book).sort()).toEqual(['coverShade', 'createdAt', 'id', 'quotes', 'status', 'title', 'updatedAt'])
    expect(book.status).toBe('read')
  })

  it('datum završetka postoji samo uz pročitanu knjigu', async () => {
    const id = await add({ status: 'read', finishedDate: '2026-12-31' })
    expect((await get(id)).finishedDate).toBe('2026-12-31')
    await saveBook(id, { title: 'Knjiga', status: 'reading', coverShade: 1, finishedDate: '2026-12-31' }, DAY)
    expect(await get(id)).not.toHaveProperty('finishedDate')
  })

  it('uređivanje čuva ocjenu, dojam, citate i korice', async () => {
    const id = await add({ status: 'read' })
    await setRating(id, 4)
    await setImpression(id, 'dojam')
    await addQuote(id, 'citat')
    const image = { data: new Uint8Array([1, 2]).buffer, mime: 'image/jpeg' }
    await saveBook(id, { title: 'Drugi', status: 'read', coverShade: 2 }, DAY, image)
    await saveBook(id, { title: 'Treći', status: 'read', coverShade: 2 }, DAY)
    expect(await get(id)).toMatchObject({ title: 'Treći', rating: 4, impression: 'dojam', quotes: ['citat'] })
    expect(await db.covers.get(id)).toMatchObject(image)
    await saveBook(id, { title: 'Treći', status: 'read', coverShade: 2 }, DAY, null)
    expect(await db.covers.count()).toBe(0)
  })

  it('ukupan broj ne može biti manji od pročitanog, a jednak završava knjigu', async () => {
    const id = await add({ totalPages: 100 })
    await addPages(id, 60, DAY)
    const fields = { title: 'Knjiga', status: 'reading', coverShade: 1 } as const
    await expect(saveBook(id, { ...fields, totalPages: 59 }, DAY)).rejects.toThrow()
    expect((await get(id)).totalPages).toBe(100)
    await saveBook(id, { ...fields, totalPages: 60 }, DAY)
    expect(await state(id)).toEqual(['read', DAY, 60])
  })
})

describe('stranice', () => {
  it('zbrajaju se, poništavaju i ne prelaze ukupan broj', async () => {
    const id = await add({ totalPages: 100 })
    await addPages(id, 30, DAY)
    const second = await addPages(id, 40, DAY)
    expect(await state(id)).toEqual(['reading', undefined, 70])
    await expect(addPages(id, 31, DAY)).rejects.toThrow()
    for (const bad of [0, -5, 1.5, NaN]) await expect(addPages(id, bad, DAY)).rejects.toThrow()
    expect(await state(id)).toEqual(['reading', undefined, 70])
    await second.undo()
    expect(await state(id)).toEqual(['reading', undefined, 30])
  })

  it('zadnja stranica stavlja knjigu na policu, a poništavanje je vraća', async () => {
    const id = await add({ totalPages: 100 })
    await addPages(id, 99, DAY)
    expect((await get(id)).status).toBe('reading')
    const { moved, undo } = await addPages(id, 1, LATER)
    expect(moved).toBe('read')
    expect(await state(id)).toEqual(['read', LATER, 100])
    await undo()
    expect(await state(id)).toEqual(['reading', undefined, 99])
  })

  it('ispravak i brisanje ispod ukupnog broja vraćaju u "Čitam", a "Poništi" vraća i prvotni datum', async () => {
    const id = await add({ totalPages: 100 })
    await addPages(id, 60, DAY)
    await addPages(id, 40, DAY)
    for (const change of [
      async () => updatePages(await entry(40), { pages: 10, date: DAY }, LATER),
      async () => deletePages(await entry(40), LATER),
    ]) {
      const { moved, undo } = await change()
      expect(moved).toBe('reading')
      expect((await state(id)).slice(0, 2)).toEqual(['reading', undefined])
      await undo()
      expect(await state(id)).toEqual(['read', DAY, 100])
    }
    await expect(updatePages(await entry(40), { pages: 41, date: DAY }, LATER)).rejects.toThrow()
  })

  it('ispravak do ukupnog broja završava knjigu, a samo novi datum unosa ne mijenja ništa drugo', async () => {
    const id = await add({ totalPages: 100 })
    await addPages(id, 40, DAY)
    expect((await updatePages(await entry(40), { pages: 40, date: '2027-01-02' }, DAY)).moved).toBeUndefined()
    expect((await entry(40)).date).toBe('2027-01-02')
    expect((await updatePages(await entry(40), { pages: 100, date: DAY }, LATER)).moved).toBe('read')
    expect(await state(id)).toEqual(['read', LATER, 100])
  })

  it('ručno završena knjiga ostaje na polici i nakon ispravka', async () => {
    const id = await add({ totalPages: 100 })
    await addPages(id, 40, DAY)
    const undo = await finishBook(id, DAY)
    expect((await updatePages(await entry(40), { pages: 30, date: DAY }, LATER)).moved).toBeUndefined()
    expect(await state(id)).toEqual(['read', DAY, 30])
    await undo()
    expect(await state(id)).toEqual(['reading', undefined, 30])
  })

  it('bez ukupnog broja nema granice ni samostalnog završetka', async () => {
    const id = await add()
    expect((await addPages(id, 5000, DAY)).moved).toBeUndefined()
    expect(await state(id)).toEqual(['reading', undefined, 5000])
    await finishBook(id, DAY)
    expect(await state(id)).toEqual(['read', DAY, 5000])
  })

  it('poništavanje ne briše ono što je upisano poslije', async () => {
    const id = await add({ totalPages: 50 })
    const { undo } = await addPages(id, 50, DAY)
    await setRating(id, 5)
    await setImpression(id, 'poslije')
    await undo()
    expect(await get(id)).toMatchObject({ status: 'reading', rating: 5, impression: 'poslije' })
  })

  it('poništavanje ne ostavlja unose bez knjige ni preko ukupnog broja', async () => {
    const id = await add({ totalPages: 100 })
    await addPages(id, 60, DAY)
    const removed = await deletePages(await entry(60), DAY)
    await addPages(id, 90, DAY)
    await expect(removed.undo()).rejects.toThrow()
    expect(await state(id)).toEqual(['reading', undefined, 90])
    await deleteBook(id)
    await expect(removed.undo()).rejects.toThrow()
    expect(await db.bookPages.count()).toBe(0)
  })
})

it('brisanje knjige uklanja i stranice i korice samo te knjige, a "Poništi" vraća sve', async () => {
  const id = await add({ title: 'Prva' })
  const other = await add({ title: 'Druga' })
  await addPages(id, 10, DAY)
  await addPages(other, 20, DAY)
  await db.covers.add({ bookId: id, data: new Uint8Array([1]).buffer, mime: 'image/jpeg', updatedAt: 1 })
  const { updatedAt: _, ...book } = await get(id)
  const undo = await deleteBook(id)
  expect([await db.books.count(), (await db.bookPages.toArray()).map((p) => p.pages), await db.covers.count()]).toEqual([1, [20], 0])
  await undo()
  expect(await get(id)).toMatchObject(book)
  expect([await db.bookPages.count(), await db.covers.count()]).toEqual([2, 1])
})

it('citati se dodaju, ispravljaju i vraćaju na isto mjesto', async () => {
  const id = await add()
  for (const text of ['a', 'b', 'c']) await addQuote(id, text)
  await updateQuote(id, 1, 'B')
  const undo = await deleteQuote(id, 1)
  expect((await get(id)).quotes).toEqual(['a', 'c'])
  await undo()
  expect((await get(id)).quotes).toEqual(['a', 'B', 'c'])
  await setImpression(id, '   ')
  expect(await get(id)).not.toHaveProperty('impression')
})

describe('polica', () => {
  const book = (title: string, finishedDate?: string, rating?: number, extra: Partial<Book> = {}): Book =>
    ({ id: title, title, status: 'read', coverShade: 1, quotes: [], createdAt: 1, updatedAt: 1, finishedDate, rating, ...extra })
  const books = [
    book('Žaba', undefined, 5), book('Čamac', '2026-12-31', 3), book('Cesta', undefined), book('Šuma', '2027-01-01', 3),
    book('Đak', '2027-12-31'), book('Zima', '2028-01-01', 4),
  ]

  it('godišnji broj na rubu godine, bez knjiga bez datuma i onih koje se čitaju', () => {
    const reading = book('Čita se', undefined, undefined, { status: 'reading' })
    expect(['2025', '2026', '2027', '2028'].map((y) => finishedInYear([...books, reading], y))).toEqual([0, 1, 2, 1])
  })

  it('po datumu: najnovije prvo, skupine po godinama, bez datuma na kraju po abecedi', () => {
    expect(shelfByYear(books).map((g) => [g.year, g.books.map((b) => b.title)])).toEqual([
      ['2028', ['Zima']], ['2027', ['Đak', 'Šuma']], ['2026', ['Čamac']], [undefined, ['Cesta', 'Žaba']],
    ])
  })

  it('po ocjeni: najviša prva, a bez ocjene na kraju', () => {
    expect(sortByRating(books).map((b) => b.title)).toEqual(['Žaba', 'Zima', 'Šuma', 'Čamac', 'Đak', 'Cesta'])
  })

  it('pretraga naslova i autora bez velikih slova i dijakritika', () => {
    const one = { title: 'Čudnovate zgode šegrta Hlapića', author: 'Ivana Brlić-Mažuranić' }
    for (const query of ['', '  ', 'cudnovate', 'ČUDNOVATE', 'segrta', 'mazuranic hlapica', 'Brlić']) expect(matchesBook(one, query), query).toBe(true)
    for (const query of ['krleža', 'hlapić krleža']) expect(matchesBook(one, query), query).toBe(false)
    expect(matchesBook({ title: 'Đuka Begović' }, 'duka')).toBe(true)
    expect(matchesBook({ title: 'Duka' }, 'Đuka')).toBe(true)
  })
})

it('napredak, oblici riječi, korice i mjere slike', () => {
  expect([percentRead(300, 299), percentRead(300, 300), percentRead(300, 0)]).toEqual([99, 100, 0])
  expect([pagesLeft({ totalPages: 10 }, 4), pagesLeft({}, 4)]).toEqual([6, Infinity])
  expect([0, 1, 2, 5, 11, 12, 21, 22, 1300].map(booksCount)).toEqual([
    '0 knjiga', '1 knjiga', '2 knjige', '5 knjiga', '11 knjiga', '12 knjiga', '21 knjiga', '22 knjige', '1.300 knjiga',
  ])
  expect([1, 24, 114].map(pagesCount)).toEqual(['1 stranica', '24 stranice', '114 stranica'])
  expect(coverArt('Šuma', 6)).toBe(coverArt('Šuma', 6))
  expect(fitInside(3000, 4000, 600, 900)).toEqual({ width: 600, height: 800 })
  expect(fitInside(1000, 6000, 600, 900)).toEqual({ width: 150, height: 900 })
  expect(fitInside(200, 300, 600, 900)).toEqual({ width: 200, height: 300 })
})
