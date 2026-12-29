import type { Debt, MoneyEntry, MoneyPlace, MoneyTransfer, PlaceId, Repayment } from '../data/types'
import type { DateStr } from './dates'

/** `at`: "Koliko je sada na Računu?" */
export const PLACES: { id: PlaceId; name: string; at: string }[] = [
  { id: 'account', name: 'Račun', at: 'na Računu' },
  { id: 'wallet', name: 'Novčanik', at: 'u Novčaniku' },
  { id: 'other', name: 'Ostalo', at: 'na mjestu Ostalo' },
]
export const placeOf = (id: PlaceId) => PLACES.find((p) => p.id === id)!
export const placeName = (id: PlaceId) => placeOf(id).name

export interface MoneyRecords {
  places: MoneyPlace[]
  entries: MoneyEntry[]
  transfers: MoneyTransfer[]
  debts: Debt[]
  repayments: Repayment[]
}

/** Koliko su svi zapisi do uključivo `today` promijenili pojedino mjesto, u centima. Budući čekaju svoj dan. */
export function movedOn({ entries, transfers, debts, repayments }: Omit<MoneyRecords, 'places'>, today: DateStr): Record<PlaceId, number> {
  const sums: Record<PlaceId, number> = { account: 0, wallet: 0, other: 0 }
  // Pogrešno upisana godina s pet znamenaka duži je tekst i uvijek je u budućnosti.
  const add = (date: DateStr, place: PlaceId | undefined, cents: number) => {
    if (place && date.length === today.length && date <= today) sums[place] += cents
  }
  for (const e of entries) add(e.date, e.place ?? 'account', e.kind === 'income' ? e.amountCents : -e.amountCents)
  for (const t of transfers) {
    add(t.date, t.from, -t.amountCents)
    add(t.date, t.to, t.amountCents)
  }
  // Posuđeno povećava stanje, a vraćeno ga smanjuje; kad duguju meni, obrnuto.
  const sign = new Map(debts.map((d) => [d.id, d.direction === 'owe' ? 1 : -1]))
  for (const d of debts) add(d.date, d.place, sign.get(d.id)! * d.amountCents)
  for (const r of repayments) add(r.date, r.place, -(sign.get(r.debtId) ?? 0) * r.amountCents)
  return sums
}

/** Današnja stanja; mjesta bez upisanog stanja nema. */
export function balancesOf(records: MoneyRecords, today: DateStr): Partial<Record<PlaceId, number>> {
  const moved = movedOn(records, today)
  return Object.fromEntries(records.places.map((p) => [p.id, p.baseCents + moved[p.id]]))
}

/** Zbroj upisanih stanja; bez ijednog ga nema. Dugovi ne ulaze. */
export function totalOf(balances: Partial<Record<PlaceId, number>>): number | undefined {
  const known = Object.values(balances)
  return known.length ? known.reduce((a, b) => a + b, 0) : undefined
}

/** Ostalo se nudi tek kad je dodano ili korišteno. */
export function shownPlaces({ places, entries, transfers, debts, repayments }: MoneyRecords): PlaceId[] {
  const other = places.some((p) => p.id === 'other') || [...entries, ...debts, ...repayments].some((r) => r.place === 'other')
    || transfers.some((t) => t.from === 'other' || t.to === 'other')
  return PLACES.map((p) => p.id).filter((id) => id !== 'other' || other)
}

/** Mjesto zadnjeg upisanog unosa. */
export function lastPlace(entries: MoneyEntry[]): PlaceId {
  const last = entries.reduce<MoneyEntry | undefined>((a, b) => (a && a.createdAt >= b.createdAt ? a : b), undefined)
  return last?.place ?? 'account'
}
