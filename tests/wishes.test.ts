import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/data/db'
import type { Wish } from '../src/data/types'
import { deleteWish, saveWish, setFulfilled, type WishFields } from '../src/data/wishes'
import { formatAmount, formatEuro, MAX_CENTS, parseCents } from '../src/domain/money'
import { parseUrl, siteName, sortWishes } from '../src/domain/wishes'

const FIELDS: WishFields = { kind: 'travel', title: 'Otok', shade: 2 }
const image = () => ({ data: new Uint8Array([1, 2, 3]).buffer, mime: 'image/jpeg' })
const only = async () => (await db.wishes.toArray())[0]

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('iznosi', () => {
  it.each([
    ['12,50', 1250], ['12.5', 1250], ['12.50', 1250], ['12', 1200], ['0', 0], ['0,05', 5], ['1.234', 123_400], ['1.234,56', 123_456],
    ['1.234.567,8', 123_456_780], [' 1 250,00 € ', 125_000], ['0,29', 29], ['1.10', 110],
  ])('%s', (text, cents) => { expect(parseCents(text)).toBe(cents) })

  it.each(['', 'abc', '-5', '12,505', '12.505,1.2', '1.23.4', '0.123', '1,234.56', '12,', ',5', '1e3', '99999999999'])('odbija „%s“', (text) => {
    expect(parseCents(text)).toBeUndefined()
  })

  it('prikaz se čita natrag kao isti iznos', () => {
    expect(formatEuro(125_000)).toBe('1.250\u00a0€')
    expect(formatEuro(8990)).toBe('89,90\u00a0€')
    expect(formatEuro(5)).toBe('0,05\u00a0€')
    for (const cents of [0, 5, 99, 100, 99_999, 100_000, 123_456, MAX_CENTS]) expect(parseCents(formatAmount(cents)), String(cents)).toBe(cents)
  })
})

describe('poveznica', () => {
  it.each([
    ['https://example.com/a?b=c#d', 'https://example.com/a?b=c#d'], ['http://example.com', 'http://example.com/'], [' example.com/a ', 'https://example.com/a'],
    ['www.example.com', 'https://www.example.com/'], ['HTTPS://Example.com/A', 'https://example.com/A'], ['example.com:8080/a', 'https://example.com:8080/a'],
  ])('%s', (text, url) => { expect(parseUrl(text)).toBe(url) })

  it.each(['', 'javascript:alert(1)', 'JavaScript:alert(1)//a.hr', 'data:text/html,a.hr', 'ftp://example.com', 'file:///a.txt', 'mailto:a@example.com', 'nije adresa', 'riječ', 'https://'])(
    'odbija „%s“', (text) => { expect(parseUrl(text)).toBeUndefined() })

  it('gumb nosi naziv stranice', () => { expect(siteName('https://www.example.com/a')).toBe('example.com') })
})

it('redoslijed: najnovije prve, ostvarene na kraju', () => {
  const wish = (id: string, createdAt: number, fulfilledDate?: string): Wish => ({ ...FIELDS, id, createdAt, updatedAt: 1, fulfilledDate })
  const sorted = sortWishes([wish('a', 1), wish('b', 4, '2026-12-31'), wish('c', 2, '2027-01-02'), wish('d', 3), wish('e', 5, '2026-12-31')])
  expect(sorted.map((w) => w.id).join('')).toBe('daceb')
})

describe('spremanje', () => {
  it('dovoljni su dio i naslov, a prazna polja se ne spremaju', async () => {
    await saveWish(undefined, { ...FIELDS, note: undefined, url: undefined, priceCents: undefined })
    expect(Object.keys(await only()).sort()).toEqual(['createdAt', 'id', 'kind', 'shade', 'title', 'updatedAt'])
  })

  it('neispravno se ne sprema ni mimo obrasca', async () => {
    for (const bad of [{ title: ' ' }, { url: 'javascript:alert(1)' }, { priceCents: 1.5 }, { priceCents: -1 }]) {
      await expect(saveWish(undefined, { ...FIELDS, ...bad }), JSON.stringify(bad)).rejects.toThrow()
    }
    await expect(saveWish('nema', FIELDS)).rejects.toThrow()
    expect(await db.wishes.count()).toBe(0)
  })

  it('izmjena čuva sliku, dok se ne zamijeni ili ukloni', async () => {
    await saveWish(undefined, { ...FIELDS, note: 'n', priceCents: 100 }, image())
    const { id, createdAt } = await only()
    await saveWish(id, { ...FIELDS, kind: 'thing', note: undefined, priceCents: undefined })
    expect(await only()).toEqual({ ...FIELDS, kind: 'thing', id, createdAt, updatedAt: expect.any(Number) })
    expect(await db.wishImages.toArray()).toMatchObject([{ wishId: id, ...image() }])
    await saveWish(id, FIELDS, null)
    expect(await db.wishImages.count()).toBe(0)
  })

  it('brisanje uklanja i sliku, a poništavanje vraća oboje', async () => {
    await saveWish(undefined, FIELDS, image())
    const before = [await only(), await db.wishImages.toArray()]
    const undo = await deleteWish((await only()).id)
    expect([await db.wishes.count(), await db.wishImages.count()]).toEqual([0, 0])
    await undo()
    expect([{ ...(await only()), updatedAt: (before[0] as Wish).updatedAt }, await db.wishImages.toArray()]).toEqual(before)
  })

  it('ostvareno se uključuje i uklanja, a poništavanje čuva kasnije izmjene', async () => {
    await saveWish(undefined, FIELDS)
    const { id } = await only()
    const undo = await setFulfilled(id, '2027-01-14')
    expect((await only()).fulfilledDate).toBe('2027-01-14')
    await saveWish(id, { ...FIELDS, title: 'Drugi naslov', fulfilledDate: '2027-01-14' })
    await undo()
    expect(await only()).not.toHaveProperty('fulfilledDate')
    expect((await only()).title).toBe('Drugi naslov')
    await setFulfilled(id, '2027-01-10')
    await (await setFulfilled(id, undefined))()
    expect((await only()).fulfilledDate).toBe('2027-01-10')
  })
})
