import type { DateStr } from '../domain/dates'
import { sumUntil } from '../domain/ledger'
import { MAX_CENTS } from '../domain/money'
import { db } from './db'
import { useLive } from './live'
import type { MoneyCategory, MoneyEntry, MoneyKind, Undo } from './types'

export type EntryFields = Pick<MoneyEntry, 'kind' | 'amountCents' | 'date' | 'categoryId' | 'note'>
export type MoneyCategoryFields = Pick<MoneyCategory, 'name' | 'icon' | 'shade'>

const inOne = <T>(work: () => Promise<T>): Promise<T> => db.transaction('rw', [db.moneyEntries, db.moneyCategories], work)

const listOf = async (kind: MoneyKind) => (await db.moneyCategories.toArray()).filter((c) => c.kind === kind).sort((a, b) => a.order - b.order)

/** Današnje stanje računa u centima, ili `undefined` ako nije upisano. Poziva se unutar transakcije. */
async function accountBalance(today: DateStr): Promise<number | undefined> {
  const base = (await db.settings.get('settings'))?.accountBaseCents
  return base === undefined ? undefined : base + sumUntil(await db.moneyEntries.toArray(), today)
}

/** Unosi mjeseca "YYYY-MM", sve kategorije, podatak postoji li ijedan unos i današnje stanje računa. */
export const useMoney = (month: string, today: DateStr) => useLive(`novac-${month}-${today}`, () => db.transaction('r', [db.moneyEntries, db.moneyCategories, db.settings], async () => ({
  month,
  entries: await db.moneyEntries.where('date').startsWith(`${month}-`).toArray(),
  categories: (await db.moneyCategories.toArray()).sort((a, b) => a.order - b.order),
  empty: !(await db.moneyEntries.limit(1).count()),
  account: await accountBalance(today),
})))

/**
 * Vraća raniji oblik unosa. Ako mu je kategorija u međuvremenu obrisana, dobiva
 * prvu iste vrste, da unos ne ostane bez nje.
 */
async function restoreEntry(entry: MoneyEntry) {
  const categories = await listOf(entry.kind)
  const known = categories.some((c) => c.id === entry.categoryId)
  await db.moneyEntries.put(known ? entry : { ...entry, categoryId: categories[0].id })
}

/** Novi unos ili izmjena postojećeg. */
export async function saveEntry(id: string | undefined, { kind, amountCents, date, categoryId, note }: EntryFields): Promise<Undo> {
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > MAX_CENTS) throw new Error('Iznos mora biti pozitivan cijeli broj centi')
  return inOne(async () => {
    if ((await db.moneyCategories.get(categoryId))?.kind !== kind) throw new Error('Kategorija ne odgovara vrsti unosa')
    const old = id === undefined ? undefined : await db.moneyEntries.get(id)
    if (id !== undefined && !old) throw new Error('Unos više ne postoji')
    const now = Date.now()
    const entry: MoneyEntry = {
      id: old?.id ?? crypto.randomUUID(), kind, amountCents, date, categoryId, ...(note && { note }), createdAt: old?.createdAt ?? now, updatedAt: now,
    }
    await db.moneyEntries.put(entry)
    return () => inOne(() => (old ? restoreEntry(old) : db.moneyEntries.delete(entry.id)))
  })
}

export function deleteEntry(id: string): Promise<Undo> {
  return inOne(async () => {
    const entry = await db.moneyEntries.get(id)
    if (!entry) throw new Error('Unos više ne postoji')
    await db.moneyEntries.delete(id)
    return () => inOne(() => restoreEntry(entry))
  })
}

export const countEntries = (categoryId: string) => db.moneyEntries.where({ categoryId }).count()

/** Nova kategorija ide na kraj svoje vrste. */
export const addMoneyCategory = (kind: MoneyKind, fields: MoneyCategoryFields) => inOne(async () => {
  const order = Math.max(-1, ...(await db.moneyCategories.toArray()).map((c) => c.order)) + 1
  await db.moneyCategories.add({ ...fields, id: crypto.randomUUID(), kind, order, updatedAt: Date.now() })
})

export async function updateMoneyCategory(id: string, fields: MoneyCategoryFields): Promise<void> {
  if (!(await db.moneyCategories.update(id, { ...fields, updatedAt: Date.now() }))) throw new Error('Kategorija više ne postoji')
}

/** Kategorija s unosima briše se samo uz zamjensku iste vrste, a zadnja svoje vrste nikad. */
export function deleteMoneyCategory(id: string, replacementId?: string): Promise<Undo> {
  return inOne(async () => {
    const category = await db.moneyCategories.get(id)
    if (!category) throw new Error('Kategorija više ne postoji')
    const others = (await listOf(category.kind)).filter((c) => c.id !== id)
    if (!others.length) throw new Error('Zadnja kategorija ne može se obrisati')
    const moved = await db.moneyEntries.where({ categoryId: id }).primaryKeys()
    if (moved.length) {
      if (!others.some((c) => c.id === replacementId)) throw new Error('Nema zamjenske kategorije')
      await db.moneyEntries.where({ categoryId: id }).modify({ categoryId: replacementId, updatedAt: Date.now() })
    }
    await db.moneyCategories.delete(id)
    return () => inOne(async () => {
      await db.moneyCategories.put(category)
      // Unos koji je u međuvremenu dobio treću kategoriju ostaje u njoj.
      await db.moneyEntries.where('id').anyOf(moved).and((e) => e.categoryId === replacementId).modify({ categoryId: id, updatedAt: Date.now() })
    })
  })
}

/** Mijenja polaznu vrijednost računa. "Poništi" vraća prijašnju, a unosi upisani u međuvremenu i dalje vrijede. */
const setBase = (baseOf: () => Promise<number | undefined>) => db.transaction('rw', [db.settings, db.moneyEntries], async (): Promise<Undo> => {
  const write = async (accountBaseCents: number | undefined) => { await db.settings.update('settings', { accountBaseCents, updatedAt: Date.now() }) }
  const old = (await db.settings.get('settings'))?.accountBaseCents
  await write(await baseOf())
  return () => write(old)
})

/**
 * Upisani iznos postaje današnje stanje. Sprema se razlika prema unosima do danas,
 * pa ga svaka kasnija promjena unosa sama pomiče, a prihod ni trošak ne nastaju.
 */
export async function saveAccount(cents: number, today: DateStr): Promise<Undo> {
  if (!Number.isInteger(cents) || Math.abs(cents) > MAX_CENTS) throw new Error('Stanje mora biti cijeli broj centi')
  return setBase(async () => cents - sumUntil(await db.moneyEntries.toArray(), today))
}

export const removeAccount = (): Promise<Undo> => setBase(async () => undefined)
