import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addSeason, deleteSeason, deleteWatched, saveWatched, setFilmRating, setWatchedImpression, updateSeason, type WatchedFields } from '../src/data/cinema'
import { db } from '../src/data/db'
import type { Season, Watched } from '../src/data/types'
import { addName, knownNames, latest, matchesWatched, sortWatched, watchedByYear, watchedInYear } from '../src/domain/cinema'

const film = (id: string, watchedDate?: string, more: Partial<Watched> = {}): Watched => ({ id, kind: 'film', title: id, watchedDate, shade: 1, createdAt: 1, updatedAt: 1, ...more })
const series = (id: string, seasons: Omit<Season, 'id'>[], more: Partial<Watched> = {}): Watched => (
  { ...film(id, undefined, more), kind: 'series', seasons: seasons.map((s, i) => ({ id: `${id}${i}`, ...s })) })
const ids = (items: Watched[]) => items.map((w) => w.id).join('')

const FIELDS: WatchedFields = { kind: 'film', title: 'Šuma', shade: 2, viewing: {} }
const SERIES: WatchedFields = { ...FIELDS, kind: 'series', viewing: { number: 1, watchedDate: '2027-01-02', rating: 5 } }
const image = () => ({ data: new Uint8Array([1, 2, 3]).buffer, mime: 'image/jpeg' })
const only = async () => (await db.watched.toArray())[0]

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('zbirka', () => {
  it('najnovije prvo, isti dan po dodavanju, bez datuma na kraju, a serija po zadnjoj sezoni', () => {
    const items = [
      film('a', '2026-12-31'), film('b'), film('c', '2027-01-10', { createdAt: 1 }), film('d', '2027-01-10', { createdAt: 2 }),
      series('e', [{ number: 2, watchedDate: '2027-01-12' }, { number: 1, watchedDate: '2025-05-05' }]), series('f', [{}], { createdAt: 5 }),
    ]
    expect(ids(sortWatched(items))).toBe('edcafb')
    expect(watchedByYear(items).map(({ year, items }) => [year, ids(items)])).toEqual([['2027', 'edc'], ['2026', 'a'], [undefined, 'fb']])
  })

  it('zadnja gledana sezona: po datumu, a bez datuma najveći broj', () => {
    expect(latest(series('a', [{ number: 3 }, { number: 1, watchedDate: '2027-01-02', rating: 2 }]))).toEqual({ season: 1, watchedDate: '2027-01-02', rating: 2 })
    expect(latest(series('a', [{ number: 1 }, { number: 3, rating: 4 }, { number: 2 }])).season).toBe(3)
    expect(latest(series('a', [{ number: 1, watchedDate: '2027-01-02' }, { number: 2, watchedDate: '2027-01-02' }])).season).toBe(2)
    expect(latest(film('a', '2027-01-02', { rating: 3 }))).toEqual({ watchedDate: '2027-01-02', rating: 3 })
  })

  it('godišnji broj: rub godine, bez datuma, a serija s više sezona jednom u svakoj godini', () => {
    const items = [
      film('a', '2026-12-31'), film('b', '2027-01-01'), film('c'),
      series('d', [{ number: 1, watchedDate: '2026-02-01' }, { number: 2, watchedDate: '2027-02-01' }, { number: 3, watchedDate: '2027-03-01' }]),
    ]
    expect(['2025', '2026', '2027'].map((y) => watchedInYear(items, y))).toEqual([0, 2, 2])
  })

  it('pretraga po naslovu i imenu, bez dijakritika', () => {
    const item = film('a', undefined, { title: 'Čuvari šume', companions: ['Đurđa', 'Vito'] })
    for (const query of ['cuvari', 'ŠUME čuv', 'durda', 'sume vito', ' ']) expect(matchesWatched(item, query), query).toBe(true)
    for (const query of ['sumeć', 'vita', 'suma vito']) expect(matchesWatched(item, query), query).toBe(false)
  })

  it('ponuđena imena: zadnja prva, svako jednom', () => {
    const items = [film('a', '2027-01-01', { companions: ['Žana', 'Vito'] }), film('b', '2027-01-05', { companions: ['žana', 'Bruno'] }), film('c', '2027-01-06', { alone: true })]
    expect(knownNames(items)).toEqual(['žana', 'Bruno', 'Vito'])
    expect(addName(['Vito'], ' zana ', ['Žana'])).toEqual(['Vito', 'Žana'])
    expect(addName(['Vito'], 'VITO', [])).toEqual(['Vito'])
    expect(addName(['Vito'], '  ', [])).toEqual(['Vito'])
    expect(addName([], ' Nova ', ['Žana'])).toEqual(['Nova'])
  })
})

describe('spremanje', () => {
  it('dovoljni su vrsta i naslov, a prazna polja se ne spremaju', async () => {
    await saveWatched(undefined, { ...FIELDS, companions: [], alone: undefined, place: undefined, impression: undefined, viewing: { watchedDate: undefined } })
    expect(Object.keys(await only()).sort()).toEqual(['createdAt', 'id', 'kind', 'shade', 'title', 'updatedAt'])
    await db.watched.clear()
    await saveWatched(undefined, { ...FIELDS, kind: 'series', viewing: { number: undefined } })
    expect((await only()).seasons).toEqual([{ id: expect.any(String) }])
  })

  it('neispravno se ne sprema ni mimo obrasca', async () => {
    for (const bad of [{ title: ' ' }, { viewing: { rating: 6 } }, { viewing: { rating: 1.5 } }]) await expect(saveWatched(undefined, { ...FIELDS, ...bad }), JSON.stringify(bad)).rejects.toThrow()
    for (const number of [0, 1.5, 100]) await expect(saveWatched(undefined, { ...SERIES, viewing: { number } })).rejects.toThrow()
    await expect(saveWatched('nema', FIELDS)).rejects.toThrow()
    expect(await db.watched.count()).toBe(0)
  })

  it('„Sama“ i imena isključuju se', async () => {
    await saveWatched(undefined, { ...FIELDS, alone: true, companions: ['Vito'] })
    expect(await only()).toMatchObject({ companions: ['Vito'] })
    expect(await only()).not.toHaveProperty('alone')
    await saveWatched((await only()).id, { ...FIELDS, alone: true, companions: [] })
    expect(await only()).toMatchObject({ alone: true })
    expect(await only()).not.toHaveProperty('companions')
  })

  it('izmjena čuva plakat, dojam i sezone', async () => {
    await saveWatched(undefined, { ...SERIES, impression: 'dojam' }, image())
    const before = await only()
    await addSeason(before.id, { number: 2 })
    await saveWatched(before.id, { ...SERIES, title: 'Drugi', viewing: { rating: 1 } })
    expect(await only()).toMatchObject({ title: 'Drugi', impression: 'dojam', seasons: [before.seasons![0], { number: 2 }], createdAt: before.createdAt })
    expect(await db.posters.toArray()).toMatchObject([{ watchedId: before.id, ...image() }])
    await saveWatched(before.id, SERIES, null)
    expect(await db.posters.count()).toBe(0)
  })

  it('promjena vrste prenosi datum i ocjenu, a s više sezona nije moguća', async () => {
    await saveWatched(undefined, SERIES)
    const { id } = await only()
    const viewing = { watchedDate: '2027-01-02', rating: 5 }
    await saveWatched(id, { ...FIELDS, viewing })
    expect(await only()).toMatchObject({ kind: 'film', ...viewing })
    expect(await only()).not.toHaveProperty('seasons')
    await saveWatched(id, { ...SERIES, viewing })
    expect(await only()).toMatchObject({ kind: 'series', seasons: [viewing] })
    expect(await only()).not.toHaveProperty('watchedDate')
    expect(await only()).not.toHaveProperty('rating')
    await addSeason(id, { number: 2 })
    await expect(saveWatched(id, FIELDS)).rejects.toThrow()
    expect((await only()).seasons).toHaveLength(2)
  })

  it('ocjena filma i dojam', async () => {
    await saveWatched(undefined, FIELDS)
    const { id } = await only()
    await setFilmRating(id, 4)
    await setWatchedImpression(id, 'Lijepo')
    expect(await only()).toMatchObject({ rating: 4, impression: 'Lijepo' })
    await setFilmRating(id, undefined)
    await setWatchedImpression(id, ' ')
    expect(Object.keys(await only()).sort()).toEqual(['createdAt', 'id', 'kind', 'shade', 'title', 'updatedAt'])
  })

  it('brisanje uklanja i plakat, a poništavanje vraća oboje', async () => {
    await saveWatched(undefined, SERIES, image())
    const before = [await only(), await db.posters.toArray()] as const
    const undo = await deleteWatched(before[0].id)
    expect([await db.watched.count(), await db.posters.count()]).toEqual([0, 0])
    await undo()
    expect([{ ...(await only()), updatedAt: before[0].updatedAt }, await db.posters.toArray()]).toEqual(before)
  })
})

it('sezone: dvostruki broj se odbija, zadnja se ne briše, a poništavanje čuva kasnije izmjene', async () => {
  await saveWatched(undefined, SERIES)
  const { id, seasons } = await only()
  const first = seasons![0]
  await expect(addSeason(id, { number: 1 })).rejects.toThrow()
  await expect(deleteSeason(id, first.id)).rejects.toThrow()
  await addSeason(id, { number: 2, rating: 3 })
  const second = (await only()).seasons![1]
  await expect(updateSeason(id, second.id, { number: 1 })).rejects.toThrow()
  await updateSeason(id, second.id, { number: 3, watchedDate: undefined })
  expect((await only()).seasons).toEqual([first, { id: second.id, number: 3 }])
  const undo = await deleteSeason(id, first.id)
  await setWatchedImpression(id, 'poslije')
  await undo()
  expect(await only()).toMatchObject({ impression: 'poslije', seasons: [{ number: 3 }, first] })
  // Filmu se sezona ne može dodati.
  await db.watched.clear()
  await saveWatched(undefined, FIELDS)
  await expect(addSeason((await only()).id, { number: 1 })).rejects.toThrow()
})
