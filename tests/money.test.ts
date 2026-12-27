import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/data/db'
import { addMoneyCategory, countEntries, deleteEntry, deleteMoneyCategory, saveEntry, updateMoneyCategory, type EntryFields } from '../src/data/money'
import type { MoneyEntry, MoneyKind } from '../src/data/types'
import { formatShare, groupByDay, sumMonth } from '../src/domain/ledger'
import { formatMoney, formatSigned, MAX_CENTS, parseCents } from '../src/domain/money'
import { MONEY_ICONS } from '../src/ui/icons'

const DAY = '2027-01-14'
const entry = (id: string, kind: MoneyKind, amountCents: number, fields: Partial<MoneyEntry> = {}): MoneyEntry =>
  ({ id, kind, amountCents, date: DAY, categoryId: 'a', createdAt: 1, updatedAt: 1, ...fields })

const idOf = async (name: string, kind: MoneyKind = 'expense') => (await db.moneyCategories.toArray()).find((c) => c.name === name && c.kind === kind)!.id
const fields = async (change: Partial<EntryFields> = {}): Promise<EntryFields> =>
  ({ kind: 'expense', amountCents: 1250, date: DAY, categoryId: await idOf('Hrana'), ...change })
const only = async () => (await db.moneyEntries.toArray())[0]
const plain = (e: MoneyEntry) => ({ ...e, updatedAt: 0 })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('prikaz iznosa', () => {
  it('uvijek dvije decimale, a predznak odvaja prihod i trošak', () => {
    expect([formatMoney(0), formatMoney(5), formatMoney(-7945), formatMoney(123_456_700)]).toEqual(['0,00\u00a0€', '0,05\u00a0€', '−79,45\u00a0€', '1.234.567,00\u00a0€'])
    expect([formatSigned(5000), formatSigned(-320), formatSigned(0), formatSigned(-0)]).toEqual(['+50,00\u00a0€', '−3,20\u00a0€', '0,00\u00a0€', '0,00\u00a0€'])
    for (const cents of [1, 99, 100, 123_456, MAX_CENTS]) expect(parseCents(formatMoney(cents).slice(0, -2)), String(cents)).toBe(cents)
  })

  it('udio', () => {
    expect([formatShare(1, 1000), formatShare(1, 3), formatShare(5, 5)]).toEqual(['<1 %', '33 %', '100 %'])
  })
})

describe('mjesečni zbrojevi', () => {
  it('prazan mjesec', () => { expect(sumMonth([])).toEqual({ income: 0, expense: 0, left: 0, spending: [] }) })

  it('0,10 + 0,20 je točno 0,30', () => {
    expect(sumMonth([entry('1', 'expense', parseCents('0,10')!), entry('2', 'expense', parseCents('0.20')!)]).expense).toBe(parseCents('0,30'))
  })

  it('negativno preostalo, a „Na što“ zbraja samo troškove, od najvećeg', () => {
    expect(sumMonth([
      entry('1', 'income', 10_000, { categoryId: 'p' }), entry('2', 'expense', 4000), entry('3', 'expense', 9000, { categoryId: 'b' }), entry('4', 'expense', 1),
    ])).toEqual({ income: 10_000, expense: 13_001, left: -3001, spending: [{ categoryId: 'b', cents: 9000 }, { categoryId: 'a', cents: 4001 }] })
  })

  it('najnoviji dan i zadnji upisani unos su prvi', () => {
    const days = groupByDay([
      entry('1', 'expense', 1, { createdAt: 1 }), entry('2', 'expense', 1, { date: '2027-01-15', createdAt: 2 }), entry('3', 'expense', 1, { createdAt: 3 }),
    ])
    expect(days.map((d) => [d.date, d.entries.map((e) => e.id).join('')])).toEqual([['2027-01-15', '2'], [DAY, '31']])
  })
})

it('početne kategorije imaju svaka svoju ikonu iz izbora', async () => {
  const categories = (await db.moneyCategories.toArray()).sort((a, b) => a.order - b.order)
  const names = (kind: MoneyKind) => categories.filter((c) => c.kind === kind).map((c) => c.name)
  expect(names('expense')).toEqual(['Hrana', 'Izlasci', 'Stan i računi', 'Prijevoz', 'Faks', 'Odjeća', 'Zdravlje', 'Ostalo'])
  expect(names('income')).toEqual(['Plaća', 'Stipendija', 'Poklon', 'Ostalo'])
  for (const c of categories) expect(MONEY_ICONS.map(([key]) => key as string), c.name).toContain(c.icon)
})

describe('unosi', () => {
  it('neispravan unos se ne sprema ni mimo obrasca', async () => {
    const income = await idOf('Plaća', 'income')
    for (const bad of [{ amountCents: 0 }, { amountCents: -5 }, { amountCents: 1.5 }, { amountCents: MAX_CENTS + 1 }, { categoryId: income }, { categoryId: 'nema' }]) {
      await expect(saveEntry(undefined, await fields(bad)), JSON.stringify(bad)).rejects.toThrow()
    }
    await expect(saveEntry('nema', await fields())).rejects.toThrow()
    expect(await db.moneyEntries.count()).toBe(0)
  })

  it('novi unos, izmjena i brisanje mogu se poništiti', async () => {
    const undoAdd = await saveEntry(undefined, await fields({ note: undefined }))
    const first = await only()
    expect(first).toEqual({ ...(await fields()), id: expect.any(String), createdAt: expect.any(Number), updatedAt: expect.any(Number) })
    expect(first).not.toHaveProperty('note')

    const undoEdit = await saveEntry(first.id, await fields({ kind: 'income', categoryId: await idOf('Plaća', 'income'), amountCents: 5, note: 'n' }))
    expect(await only()).toMatchObject({ id: first.id, createdAt: first.createdAt, kind: 'income', amountCents: 5, note: 'n' })
    await undoEdit()
    expect(await only()).toEqual(first)

    const undoDelete = await deleteEntry(first.id)
    expect(await db.moneyEntries.count()).toBe(0)
    await undoDelete()
    expect(await only()).toEqual(first)
    await undoAdd()
    expect(await db.moneyEntries.count()).toBe(0)
  })

  it('poništeno brisanje ne ostaje bez kategorije ako je ona u međuvremenu obrisana', async () => {
    const health = await idOf('Zdravlje')
    await saveEntry(undefined, await fields({ categoryId: health }))
    const undo = await deleteEntry((await only()).id)
    await deleteMoneyCategory(health)
    await undo()
    expect((await only()).categoryId).toBe(await idOf('Hrana'))
  })
})

describe('kategorije novca', () => {
  it('nova ide na kraj, a izmjena ne dira vrstu ni redoslijed', async () => {
    await addMoneyCategory('expense', { name: 'Vlastita', icon: 'heart', shade: 2 })
    const id = await idOf('Vlastita')
    expect(await db.moneyCategories.get(id)).toMatchObject({ kind: 'expense', order: 12 })
    await updateMoneyCategory(id, { name: 'Druga', icon: 'note', shade: 3 })
    expect(await db.moneyCategories.get(id)).toMatchObject({ name: 'Druga', icon: 'note', shade: 3, kind: 'expense', order: 12 })
    await expect(updateMoneyCategory('nema', { name: 'x', icon: 'note', shade: 3 })).rejects.toThrow()
  })

  it('s unosima se briše samo uz zamjensku iste vrste', async () => {
    const [food, other, salary] = [await idOf('Hrana'), await idOf('Ostalo'), await idOf('Plaća', 'income')]
    for (const note of ['1', '2']) await saveEntry(undefined, await fields({ note }))
    await saveEntry(undefined, await fields({ categoryId: other, note: 'tuđi' }))
    const before = (await db.moneyEntries.toArray()).map(plain)
    for (const bad of [undefined, food, salary, 'nema']) await expect(deleteMoneyCategory(food, bad), String(bad)).rejects.toThrow()
    expect(await db.moneyCategories.count()).toBe(12)

    const undo = await deleteMoneyCategory(food, other)
    expect([await countEntries(other), await db.moneyCategories.get(food)]).toEqual([3, undefined])
    await undo()
    expect((await db.moneyEntries.toArray()).map(plain)).toEqual(before)
    expect(await db.moneyCategories.count()).toBe(12)
  })

  it('zadnja svoje vrste ostaje', async () => {
    const income = (await db.moneyCategories.toArray()).filter((c) => c.kind === 'income')
    for (const { id } of income.slice(1)) await deleteMoneyCategory(id)
    await expect(deleteMoneyCategory(income[0].id)).rejects.toThrow()
    expect(await db.moneyCategories.get(income[0].id)).toBeDefined()
  })
})
