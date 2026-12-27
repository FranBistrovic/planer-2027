import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/data/db'
import type { PaidTrip, Wish } from '../src/data/types'
import { deleteWish, saveWish, setFulfilled, setPaid, type WishFields } from '../src/data/wishes'
import { formatAmount, formatEuro, MAX_CENTS, parseCents } from '../src/domain/money'
import { paidTrip, parseUrl, siteName, sortWishes, tripDates, tripError, tripNights, tripsOf } from '../src/domain/wishes'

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

describe('uplaćeno putovanje', () => {
  it.each<[PaidTrip, string | undefined, string | undefined]>([
    [{ arrival: '2027-03-12', departure: '2027-03-16' }, '12. – 16. 3. 2027.', '4 noći'],
    [{ arrival: '2027-03-12', departure: '2027-03-12' }, '12. 3. 2027.', 'bez noćenja'],
    [{ arrival: '2027-03-31', departure: '2027-04-01' }, '31. 3. – 1. 4. 2027.', '1 noć'],
    [{ arrival: '2027-12-30', departure: '2028-01-02' }, '30. 12. 2027. – 2. 1. 2028.', '3 noći'],
    // Isti mjesec, ali druga godina.
    [{ arrival: '2027-03-12', departure: '2028-03-16' }, '12. 3. 2027. – 16. 3. 2028.', '370 noći'],
    // Preko pomaka sata.
    [{ arrival: '2027-03-27', departure: '2027-04-17' }, '27. 3. – 17. 4. 2027.', '21 noć'],
    [{ arrival: '2027-03-12' }, 'od 12. 3. 2027.', undefined],
    [{ departure: '2027-03-16' }, 'do 16. 3. 2027.', undefined],
    [{}, undefined, undefined],
  ])('%j', (paid, dates, nights) => { expect([tripDates(paid), tripNights(paid)]).toEqual([dates, nights]) })

  it('odlazak prije dolaska', () => {
    expect(tripError({ arrival: '2027-03-12', departure: '2027-03-11' })).toMatch(/Odlazak/)
    expect(tripError({ arrival: '2027-03-12', departure: '2027-03-12' })).toBeUndefined()
    expect(tripError({ departure: '2027-03-11' })).toBeUndefined()
  })

  it('u kalendar ulaze samo uplaćena putovanja s datumom', () => {
    const wish = (id: string, paid?: PaidTrip, kind: Wish['kind'] = 'travel'): Wish => ({ ...FIELDS, kind, id, paid, createdAt: 1, updatedAt: 1 })
    const dates = { arrival: '2027-03-12', departure: '2027-03-16' }
    const trips = tripsOf([wish('a', dates), wish('b'), wish('c', {}), wish('d', dates, 'thing'), wish('e', { departure: '2027-01-05' })])
    expect(trips.map((t) => [t.wishId, t.start, t.end])).toEqual([['e', '2027-01-05', '2027-01-05'], ['a', '2027-03-12', '2027-03-16']])
    expect(paidTrip(wish('d', dates, 'thing'))).toBeUndefined()
  })

  it('sprema se uz početnu cijenu, a uređivanje i ostvarenje želje ga čuvaju', async () => {
    await saveWish(undefined, { ...FIELDS, priceCents: 30_000 }, image())
    const { id } = await only()
    await setPaid(id, { cents: 32_050, arrival: '2027-03-12', departure: undefined })
    expect((await only()).paid).toEqual({ cents: 32_050, arrival: '2027-03-12' })
    expect(Object.keys((await only()).paid!)).toEqual(['cents', 'arrival'])
    await saveWish(id, { ...FIELDS, title: 'Drugi', priceCents: 30_000 })
    await setFulfilled(id, '2027-03-16')
    expect(await only()).toMatchObject({ title: 'Drugi', priceCents: 30_000, fulfilledDate: '2027-03-16', paid: { cents: 32_050 } })
    // Oznake se uklanjaju neovisno.
    await setFulfilled(id, undefined)
    expect((await only()).paid).toBeDefined()
    await setPaid(id, undefined)
    expect(await only()).not.toHaveProperty('paid')
    expect(await only()).toMatchObject({ priceCents: 30_000 })
    expect(await db.wishImages.count()).toBe(1)
    expect(await db.moneyEntries.count()).toBe(0)
    expect(await db.events.count()).toBe(0)
  })

  it('poništavanje vraća prijašnje podatke i čuva kasnije izmjene, a brisanje želje i uplatu', async () => {
    await saveWish(undefined, FIELDS)
    const { id } = await only()
    const paid = { arrival: '2027-03-12' }
    await (await setPaid(id, {}))()
    expect(await only()).not.toHaveProperty('paid')
    await setPaid(id, paid)
    const undo = await setPaid(id, { arrival: '2027-04-01' })
    await saveWish(id, { ...FIELDS, title: 'Drugi' })
    await undo()
    expect(await only()).toMatchObject({ title: 'Drugi', paid })
    const restore = await deleteWish(id)
    expect(tripsOf(await db.wishes.toArray())).toEqual([])
    await restore()
    expect(tripsOf(await db.wishes.toArray())).toMatchObject([{ wishId: id, start: '2027-03-12' }])
  })

  it('neispravno se ne sprema ni mimo obrasca', async () => {
    await saveWish(undefined, FIELDS)
    const { id } = await only()
    for (const bad of [{ cents: 1.5 }, { cents: -1 }, { arrival: '2027-03-12', departure: '2027-03-11' }]) await expect(setPaid(id, bad)).rejects.toThrow()
    await saveWish(id, { ...FIELDS, kind: 'thing' })
    await expect(setPaid(id, {})).rejects.toThrow()
    expect(await only()).not.toHaveProperty('paid')
  })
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
