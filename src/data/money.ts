import type { Table } from 'dexie'
import type { DateStr } from '../domain/dates'
import { debtStates } from '../domain/debts'
import { MAX_CENTS } from '../domain/money'
import { balancesOf, movedOn, type MoneyRecords } from '../domain/places'
import { db } from './db'
import { useLive } from './live'
import type { Debt, MoneyCategory, MoneyEntry, MoneyKind, MoneyPlace, MoneyTransfer, PlaceId, Repayment, Undo } from './types'

export type EntryFields = Pick<MoneyEntry, 'kind' | 'amountCents' | 'date' | 'categoryId' | 'note'> & { place?: PlaceId }
export type TransferFields = Pick<MoneyTransfer, 'from' | 'to' | 'amountCents' | 'date' | 'note'>
export type DebtFields = Pick<Debt, 'direction' | 'person' | 'amountCents' | 'date' | 'dueDate' | 'note' | 'place'>
export type RepaymentFields = Pick<Repayment, 'amountCents' | 'date' | 'place' | 'categoryId'>
export type MoneyCategoryFields = Pick<MoneyCategory, 'name' | 'icon' | 'shade'>

const tables = [db.moneyEntries, db.moneyCategories, db.moneyPlaces, db.moneyTransfers, db.debts, db.repayments]
const inOne = <T>(work: () => Promise<T>): Promise<T> => db.transaction('rw', tables, work)

const listOf = async (kind: MoneyKind) => (await db.moneyCategories.toArray()).filter((c) => c.kind === kind).sort((a, b) => a.order - b.order)

/** Svi zapisi Novca. Poziva se unutar transakcije. */
async function readRecords(): Promise<MoneyRecords> {
  const [places, entries, transfers, debts, repayments] = await Promise.all([
    db.moneyPlaces.toArray(), db.moneyEntries.toArray(), db.moneyTransfers.toArray(), db.debts.toArray(), db.repayments.toArray(),
  ])
  return { places, entries, transfers, debts, repayments }
}

/** Svi zapisi i kategorije, pa promjena mjeseca ili godine ne čeka bazu. */
export const useMoney = () => useLive('novac', () => db.transaction('r', tables, async () => ({
  ...(await readRecords()),
  categories: (await db.moneyCategories.toArray()).sort((a, b) => a.order - b.order),
})))
export type Money = NonNullable<ReturnType<typeof useMoney>>

function checkAmount(cents: number) {
  if (!Number.isInteger(cents) || cents <= 0 || cents > MAX_CENTS) throw new Error('Iznos mora biti pozitivan cijeli broj centi')
}

/** Prazna polja se ne spremaju. */
const filled = <T extends object>(fields: T) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== '')) as T

const stamps = (old: { id: string; createdAt: number } | undefined) => ({ id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now() })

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
export async function saveEntry(id: string | undefined, { kind, amountCents, date, categoryId, place, note }: EntryFields): Promise<Undo> {
  checkAmount(amountCents)
  return inOne(async () => {
    if ((await db.moneyCategories.get(categoryId))?.kind !== kind) throw new Error('Kategorija ne odgovara vrsti unosa')
    const old = id === undefined ? undefined : await db.moneyEntries.get(id)
    if (id !== undefined && !old) throw new Error('Unos više ne postoji')
    const entry: MoneyEntry = filled({ kind, amountCents, date, categoryId, place: place === 'account' ? undefined : place, note, ...stamps(old) })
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

/** Unosi i povrati dugova u kategoriji. */
export const countEntries = async (categoryId: string) =>
  (await db.moneyEntries.where({ categoryId }).count()) + (await db.repayments.where({ categoryId }).count())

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
    const holders = [db.moneyEntries, db.repayments] as unknown as Table<Pick<Repayment, 'id' | 'categoryId' | 'updatedAt'>, string>[]
    const moved = await Promise.all(holders.map((t) => t.where({ categoryId: id }).primaryKeys()))
    if (moved.flat().length) {
      if (!others.some((c) => c.id === replacementId)) throw new Error('Nema zamjenske kategorije')
      for (const t of holders) await t.where({ categoryId: id }).modify({ categoryId: replacementId, updatedAt: Date.now() })
    }
    await db.moneyCategories.delete(id)
    return () => inOne(async () => {
      await db.moneyCategories.put(category)
      // Unos koji je u međuvremenu dobio treću kategoriju ostaje u njoj.
      for (const [i, t] of holders.entries()) await t.where('id').anyOf(moved[i]).and((e) => e.categoryId === replacementId).modify({ categoryId: id, updatedAt: Date.now() })
    })
  })
}

/** "Poništi" vraća prijašnju polaznu vrijednost, a zapisi upisani u međuvremenu i dalje vrijede. */
async function putPlace(id: PlaceId, baseCents: number | undefined): Promise<Undo> {
  const old = await db.moneyPlaces.get(id)
  const write = async (place: MoneyPlace | undefined) => { await (place ? db.moneyPlaces.put({ ...place, updatedAt: Date.now() }) : db.moneyPlaces.delete(id)) }
  await write(baseCents === undefined ? undefined : { id, baseCents, updatedAt: 0 })
  return () => write(old)
}

/**
 * Upisani iznos postaje današnje stanje mjesta. Sprema se razlika prema zapisima do danas,
 * pa ga svaka kasnija promjena sama pomiče, a prihod ni trošak ne nastaju.
 */
export async function saveBalance(place: PlaceId, cents: number, today: DateStr): Promise<Undo> {
  if (!Number.isInteger(cents) || Math.abs(cents) > MAX_CENTS) throw new Error('Stanje mora biti cijeli broj centi')
  return inOne(async () => putPlace(place, cents - movedOn(await readRecords(), today)[place]))
}

export const removeBalance = (place: PlaceId): Promise<Undo> => inOne(() => putPlace(place, undefined))

/** Novo premještanje ili izmjena postojećeg. Mjesto bez stanja kreće od nule, da Ukupno ostane isto. */
export async function saveTransfer(id: string | undefined, { from, to, amountCents, date, note }: TransferFields, today: DateStr): Promise<Undo> {
  checkAmount(amountCents)
  if (from === to) throw new Error('Mjesta moraju biti različita')
  return inOne(async () => {
    const old = id === undefined ? undefined : await db.moneyTransfers.get(id)
    if (id !== undefined && !old) throw new Error('Premještanje više ne postoji')
    const records = await readRecords()
    const balances = balancesOf(records, today)
    if (balances[from] === undefined) throw new Error('Mjesto s kojeg se premješta nema stanje')
    const undoStart = balances[to] === undefined ? await putPlace(to, 0 - movedOn(records, today)[to]) : undefined
    const transfer: MoneyTransfer = filled({ from, to, amountCents, date, note, ...stamps(old) })
    await db.moneyTransfers.put(transfer)
    return () => inOne(async () => {
      if (old) await db.moneyTransfers.put(old)
      else await db.moneyTransfers.delete(transfer.id)
      await undoStart?.()
    })
  })
}

export const deleteTransfer = (id: string): Promise<Undo> => inOne(async () => {
  const transfer = await db.moneyTransfers.get(id)
  if (!transfer) throw new Error('Premještanje više ne postoji')
  await db.moneyTransfers.delete(id)
  return async () => { await db.moneyTransfers.put(transfer) }
})

async function getDebt(id: string) {
  const debt = await db.debts.get(id)
  if (!debt) throw new Error('Dug više ne postoji')
  return debtStates([debt], await db.repayments.where({ debtId: id }).toArray())[0]
}

export async function saveDebt(id: string | undefined, { direction, person, amountCents, date, dueDate, note, place }: DebtFields): Promise<Undo> {
  checkAmount(amountCents)
  if (!person.trim()) throw new Error('Dug mora imati osobu')
  if (dueDate && dueDate < date) throw new Error('Rok ne može biti prije datuma duga')
  return inOne(async () => {
    const old = id === undefined ? undefined : await getDebt(id)
    if (old && amountCents < old.repaid) throw new Error('Dug ne može biti manji od vraćenog')
    if (old?.repaid && direction !== old.direction) throw new Error('Dug s povratom ne može promijeniti smjer')
    const debt: Debt = filled({ direction, person: person.trim(), amountCents, date, dueDate, note, place, ...stamps(old) })
    const before = id === undefined ? undefined : await db.debts.get(id)
    await db.debts.put(debt)
    return () => inOne(async () => {
      if (before) return void await db.debts.put(before)
      await db.debts.delete(debt.id)
      await db.repayments.where({ debtId: debt.id }).delete()
    })
  })
}

/** Briše dug s povratima, pa nestaju i njihove promjene stanja i pregleda. */
export const deleteDebt = (id: string): Promise<Undo> => inOne(async () => {
  const debt = await db.debts.get(id)
  if (!debt) throw new Error('Dug više ne postoji')
  const repayments = await db.repayments.where({ debtId: id }).toArray()
  await db.debts.delete(id)
  await db.repayments.bulkDelete(repayments.map((r) => r.id))
  return () => inOne(async () => {
    await db.debts.put(debt)
    for (const r of repayments) await restoreRepayment(r)
  })
})

/** Kao i kod unosa, povrat čija je kategorija u međuvremenu obrisana dobiva prvu iste vrste. */
async function restoreRepayment(repayment: Repayment) {
  const debt = await db.debts.get(repayment.debtId)
  if (!debt) return
  const categories = await listOf(debt.direction === 'owe' ? 'expense' : 'income')
  const known = !repayment.categoryId || categories.some((c) => c.id === repayment.categoryId)
  await db.repayments.put(known ? repayment : { ...repayment, categoryId: categories[0].id })
}

/** Djelomičan ili potpun povrat. */
export async function addRepayment(debtId: string, { amountCents, date, place, categoryId }: RepaymentFields): Promise<Undo> {
  checkAmount(amountCents)
  return inOne(async () => {
    const debt = await getDebt(debtId)
    if (amountCents > debt.left) throw new Error('Povrat ne može biti veći od duga')
    if (categoryId && (await db.moneyCategories.get(categoryId))?.kind !== (debt.direction === 'owe' ? 'expense' : 'income')) throw new Error('Kategorija ne odgovara povratu')
    const repayment: Repayment = filled({ debtId, amountCents, date, place, categoryId, ...stamps(undefined) })
    await db.repayments.add(repayment)
    return async () => { await db.repayments.delete(repayment.id) }
  })
}

/** Poništava povrat: vraćaju se i stanje i pregled. */
export const deleteRepayment = (id: string): Promise<Undo> => inOne(async () => {
  const repayment = await db.repayments.get(id)
  if (!repayment) throw new Error('Povrat više ne postoji')
  await db.repayments.delete(id)
  return () => inOne(() => restoreRepayment(repayment))
})
