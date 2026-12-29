import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/data/db'
import { addMoneyCategory, countEntries, addRepayment, deleteDebt, deleteEntry, deleteMoneyCategory, deleteRepayment, deleteTransfer, removeBalance, saveBalance, saveDebt, saveEntry, saveTransfer, updateMoneyCategory, type EntryFields } from '../src/data/money'
import type { MoneyEntry, MoneyKind, PlaceId } from '../src/data/types'
import { openDebts, settledDebts } from '../src/domain/debts'
import { formatShare, groupByDay, inMonth, ledgerOf, sumMonth, sumYear, type LedgerEntry } from '../src/domain/ledger'
import { balancesOf, lastPlace, shownPlaces, totalOf } from '../src/domain/places'
import { formatMoney, formatSigned, MAX_CENTS, parseCents, parseSignedCents, toggleMinus } from '../src/domain/money'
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

describe('stanje na računu', () => {
  const balance = async (day = DAY) => {
    const [places, entries] = [await db.moneyPlaces.toArray(), await db.moneyEntries.toArray()]
    return balancesOf({ places, entries, transfers: [], debts: [], repayments: [] }, day).account
  }
  const income = async (amountCents: number, change: Partial<EntryFields> = {}) => fields({ kind: 'income', categoryId: await idOf('Plaća', 'income'), amountCents, ...change })

  it('iznos: isti oblici kao trošak, uz nulu i minus', () => {
    expect(['12,50', '12.5', '1.234,56', '0', '-0', '-12,50', '−1.234', ' – 5 €'].map(parseSignedCents)).toEqual([1250, 1250, 123_456, 0, 0, -1250, -123_400, -500])
    for (const bad of ['', '-', '--5', '5-', '12,505', 'abc']) expect(parseSignedCents(bad), bad).toBeUndefined()
    expect([toggleMinus('5'), toggleMinus('−5'), toggleMinus('')]).toEqual(['−5', '5', '−'])
  })

  it('upis uz postojeće unose vrijedi točno, a unosi ostaju isti', async () => {
    await saveEntry(undefined, await fields())
    await saveEntry(undefined, await income(50_000))
    const before = await db.moneyEntries.toArray()
    expect(await balance()).toBeUndefined()
    for (const cents of [100_000, 0, -4210]) {
      await saveBalance('account', cents, DAY)
      expect(await balance()).toBe(cents)
    }
    expect(await db.moneyEntries.toArray()).toEqual(before)
  })

  it('novi unosi, izmjena i brisanje starog, i svako „Poništi“', async () => {
    await saveEntry(undefined, await fields({ amountCents: 1000 }))
    const { id } = await only()
    await saveBalance('account', 10_000, DAY)
    const undoIncome = await saveEntry(undefined, await income(2010))
    expect(await balance()).toBe(12_010)
    await saveEntry(undefined, await fields({ amountCents: 20 }))
    expect(await balance()).toBe(11_990)
    const undoEdit = await saveEntry(id, await fields({ amountCents: 1500 }))
    expect(await balance()).toBe(11_490)
    await undoEdit()
    expect(await balance()).toBe(11_990)
    const undoDelete = await deleteEntry(id)
    expect(await balance()).toBe(12_990)
    await undoDelete()
    await undoIncome()
    expect(await balance()).toBe(9980)
  })

  it('budući unos ulazi tek na svoj dan, i kad je upisan prije stanja', async () => {
    await saveEntry(undefined, await fields({ amountCents: 300, date: '2027-01-15' }))
    await saveBalance('account', 1000, DAY)
    await saveEntry(undefined, await income(50, { date: '2027-02-01' }))
    await saveEntry(undefined, await fields({ amountCents: 7, date: '20270-01-01' }))
    expect(await Promise.all([DAY, '2027-01-15', '2027-01-31', '2027-02-01'].map(balance))).toEqual([1000, 700, 700, 750])
  })

  it('usklađivanje i uklanjanje mogu se poništiti, uz unos upisan u međuvremenu', async () => {
    await saveBalance('account', 1000, DAY)
    const undoSync = await saveBalance('account', 800, DAY)
    await saveEntry(undefined, await fields({ amountCents: 100 }))
    expect(await balance()).toBe(700)
    await undoSync()
    expect(await balance()).toBe(900)
    const undoRemove = await removeBalance('account')
    expect(await db.moneyPlaces.count()).toBe(0)
    await undoRemove()
    expect(await balance()).toBe(900)
  })

  it('neispravno stanje se ne sprema', async () => {
    for (const bad of [1.5, NaN, MAX_CENTS + 1, -MAX_CENTS - 1]) await expect(saveBalance('account', bad, DAY), String(bad)).rejects.toThrow()
    expect(await balance()).toBeUndefined()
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

describe('više mjesta', () => {
  const records = async () => ({
    places: await db.moneyPlaces.toArray(), entries: await db.moneyEntries.toArray(), transfers: await db.moneyTransfers.toArray(),
    debts: await db.debts.toArray(), repayments: await db.repayments.toArray(),
  })
  const balances = async (day = DAY) => balancesOf(await records(), day)
  const ledger = async () => { const r = await records(); return ledgerOf(r.entries, r.debts, r.repayments) }
  const debtOf = async (direction: 'owe' | 'lent', amountCents: number, place?: PlaceId) => {
    const undo = await saveDebt(undefined, { direction, person: 'Osoba', amountCents, date: DAY, place })
    return { undo, id: (await db.debts.toArray()).at(-1)!.id }
  }
  beforeEach(async () => {
    await saveBalance('account', 100_001, DAY)
    await saveBalance('wallet', 2000, DAY)
  })

  it('unos mijenja samo svoje mjesto, a Račun se ne zapisuje posebno', async () => {
    await saveEntry(undefined, await fields({ amountCents: 1, place: 'account' }))
    expect(await only()).not.toHaveProperty('place')
    await saveEntry(undefined, await fields({ amountCents: 333, place: 'wallet' }))
    expect(await balances()).toEqual({ account: 100_000, wallet: 1667 })
    expect(lastPlace([entry('a', 'expense', 1, { createdAt: 5, place: 'wallet' }), entry('b', 'expense', 1, { createdAt: 4 })])).toBe('wallet')
    expect(lastPlace([])).toBe('account')
  })

  it('premještanje ne mijenja Ukupno ni pregled; izmjena, brisanje i „Poništi“ vraćaju stanja', async () => {
    const move = { from: 'account', to: 'wallet', amountCents: 5000, date: DAY } as const
    const undo = await saveTransfer(undefined, move, DAY)
    expect(await balances()).toEqual({ account: 95_001, wallet: 7000 })
    expect([totalOf(await balances()), await ledger()]).toEqual([102_001, []])
    const { id } = (await db.moneyTransfers.toArray())[0]
    const undoEdit = await saveTransfer(id, { ...move, from: 'wallet', to: 'account', amountCents: 100 }, DAY)
    expect(await balances()).toEqual({ account: 100_101, wallet: 1900 })
    await undoEdit()
    const undoDelete = await deleteTransfer(id)
    expect(await balances()).toEqual({ account: 100_001, wallet: 2000 })
    await undoDelete()
    expect(await balances()).toEqual({ account: 95_001, wallet: 7000 })
    await undo()
    expect(await balances()).toEqual({ account: 100_001, wallet: 2000 })
    // Budući prijenos čeka svoj dan na oba mjesta.
    await saveTransfer(undefined, { ...move, date: '2027-01-15' }, DAY)
    expect([await balances(), await balances('2027-01-15')]).toEqual([{ account: 100_001, wallet: 2000 }, { account: 95_001, wallet: 7000 }])
  })

  it('mjesto bez stanja pri prvom premještanju kreće od nule, i uz ranije unose', async () => {
    await saveEntry(undefined, await fields({ amountCents: 700, place: 'other' }))
    expect((await balances()).other).toBeUndefined()
    expect(shownPlaces(await records())).toEqual(['account', 'wallet', 'other'])
    const undo = await saveTransfer(undefined, { from: 'account', to: 'other', amountCents: 5000, date: DAY }, DAY)
    expect(await balances()).toEqual({ account: 95_001, wallet: 2000, other: 5000 })
    await undo()
    expect(await balances()).toEqual({ account: 100_001, wallet: 2000 })
    await expect(saveTransfer(undefined, { from: 'other', to: 'account', amountCents: 1, date: DAY }, DAY)).rejects.toThrow()
    await expect(saveTransfer(undefined, { from: 'account', to: 'account', amountCents: 1, date: DAY }, DAY)).rejects.toThrow()
  })

  it.each([['owe', 1, 'expense'], ['lent', -1, 'income']] as const)('dug %s: djelomičan i potpun povrat, i poništavanje svakog', async (direction, sign, kind) => {
    const { id } = await debtOf(direction, 5000, 'wallet')
    expect(await balances()).toEqual({ account: 100_001, wallet: 2000 + sign * 5000 })
    const category = await idOf('Ostalo', kind)
    await addRepayment(id, { amountCents: 1999, date: DAY, place: 'account', categoryId: category })
    // Isti povrat mijenja stanje jednom, iako je upisan i u pregled.
    expect(await balances()).toEqual({ account: 100_001 - sign * 1999, wallet: 2000 + sign * 5000 })
    expect(sumMonth(await ledger())).toMatchObject({ [kind]: 1999, left: -sign * 1999 })
    await expect(addRepayment(id, { amountCents: 3002, date: DAY })).rejects.toThrow()
    const state = async () => { const r = await records(); return [openDebts(r.debts, r.repayments).map((d) => d.left), settledDebts(r.debts, r.repayments).length] }
    expect(await state()).toEqual([[3001], 0])
    await expect(saveDebt(id, { direction, person: 'Osoba', amountCents: 1998, date: DAY })).rejects.toThrow()

    const undoLast = await addRepayment(id, { amountCents: 3001, date: DAY, place: 'wallet' })
    expect(await state()).toEqual([[], 1])
    expect(await balances()).toEqual({ account: 100_001 - sign * 1999, wallet: 2000 + sign * 1999 })
    expect(sumMonth(await ledger())[kind]).toBe(1999)
    await undoLast()
    expect(await state()).toEqual([[3001], 0])

    const first = (await db.repayments.toArray())[0]
    const undoRemove = await deleteRepayment(first.id)
    expect([await balances(), await ledger()]).toEqual([{ account: 100_001, wallet: 2000 + sign * 5000 }, []])
    await undoRemove()
    const undoDebt = await deleteDebt(id)
    expect([await balances(), await db.repayments.count(), await ledger()]).toEqual([{ account: 100_001, wallet: 2000 }, 0, []])
    await undoDebt()
    expect(await balances()).toEqual({ account: 100_001 - sign * 1999, wallet: 2000 + sign * 5000 })
    expect(sumMonth(await ledger())[kind]).toBe(1999)
  })

  it('dug i povrat uz „Ne mijenjaj stanje“ ne diraju ništa, a kategorija povrata seli se kao i kod unosa', async () => {
    const { id, undo } = await debtOf('owe', 900)
    const health = await idOf('Zdravlje')
    await addRepayment(id, { amountCents: 900, date: DAY, categoryId: health })
    expect(await balances()).toEqual({ account: 100_001, wallet: 2000 })
    expect(await countEntries(health)).toBe(1)
    await expect(deleteMoneyCategory(health)).rejects.toThrow()
    const undoCategory = await deleteMoneyCategory(health, await idOf('Hrana'))
    expect((await db.repayments.toArray())[0].categoryId).toBe(await idOf('Hrana'))
    await undoCategory()
    expect((await db.repayments.toArray())[0].categoryId).toBe(health)
    await undo()
    expect([await db.debts.count(), await db.repayments.count()]).toEqual([0, 0])
  })
})

describe('grafovi', () => {
  const at = (date: string, kind: MoneyKind, amountCents: number): LedgerEntry => ({ ...entry(date + kind + amountCents, kind, amountCents), date })
  const all = [
    at('2026-12-31', 'expense', 10), at('2027-01-01', 'expense', 20), at('2027-01-31', 'income', 1), at('2027-03-05', 'income', 500),
    at('2027-05-02', 'expense', MAX_CENTS), at('2027-12-31', 'expense', 3), at('2028-01-01', 'expense', 7), at('20270-01-01', 'expense', 9),
  ]

  it('zbroj godine i svaki mjesec podudaraju se s mjesečnim pregledom', () => {
    for (const kind of ['expense', 'income'] as const) {
      for (const year of ['2026', '2027', '2028']) {
        const { months, total } = sumYear(all, year, kind, '2028-02-01')
        for (const { month, cents } of months) expect(cents, month).toBe(sumMonth(inMonth(all, month))[kind])
        expect(total).toBe(sumMonth(all.filter((e) => e.date.startsWith(`${year}-`)))[kind])
      }
    }
    expect(sumYear(all, '2027', 'expense', '2028-02-01').total).toBe(MAX_CENTS + 23)
  })

  it('prosjek: samo završeni mjeseci s unosima, tek kad su dva', () => {
    const average = (today: string, kind: MoneyKind = 'expense') => sumYear(all, '2027', kind, today).average
    expect([average('2027-01-31'), average('2027-02-01'), average('2027-03-31')]).toEqual([undefined, undefined, undefined])
    // Ožujak ima samo prihod, pa ulazi s nula eura troška.
    expect([average('2027-04-01'), average('2027-04-01', 'income')]).toEqual([10, 251])
    expect(sumYear([], '2027', 'expense', '2028-01-01')).toMatchObject({ total: 0 })
  })
})
