import type { Debt, MoneyEntry, MoneyKind, PlaceId, Repayment } from '../data/types'
import type { DateStr } from './dates'

export interface MonthTotals {
  income: number
  expense: number
  /** Primljeno manje potrošeno u istom mjesecu, bez prijenosa iz prošlog. */
  left: number
  /** Troškovi po kategoriji, od najvećeg. */
  spending: { categoryId: string; cents: number }[]
}

/** Zbrojevi u cijelim centima. */
export function sumMonth(entries: Pick<MoneyEntry, 'kind' | 'amountCents' | 'categoryId'>[]): MonthTotals {
  const totals: Record<MoneyKind, number> = { income: 0, expense: 0 }
  const byCategory = new Map<string, number>()
  for (const { kind, amountCents, categoryId } of entries) {
    totals[kind] += amountCents
    if (kind === 'expense') byCategory.set(categoryId, (byCategory.get(categoryId) ?? 0) + amountCents)
  }
  const spending = [...byCategory].map(([categoryId, cents]) => ({ categoryId, cents })).sort((a, b) => b.cents - a.cents)
  return { ...totals, left: totals.income - totals.expense, spending }
}

/** Redak pregleda: unos ili povrat duga upisan i kao trošak, odnosno prihod. */
export interface LedgerEntry extends Pick<MoneyEntry, 'id' | 'kind' | 'amountCents' | 'date' | 'categoryId' | 'note' | 'createdAt'> {
  place?: PlaceId
  debtId?: string
}

/** Sve što ulazi u mjesečni pregled i grafove. Premještanja, usklađivanja i ostali povrati ne ulaze. */
export function ledgerOf(entries: MoneyEntry[], debts: Debt[], repayments: Repayment[]): LedgerEntry[] {
  const byId = new Map(debts.map((d) => [d.id, d]))
  return [...entries, ...repayments.flatMap(({ id, debtId, amountCents, date, place, categoryId, createdAt }): LedgerEntry[] => {
    const debt = byId.get(debtId)
    if (!debt || !categoryId) return []
    const kind = debt.direction === 'owe' ? 'expense' : 'income'
    return [{ id, debtId, kind, amountCents, date, place, categoryId, createdAt, note: `Povrat duga, ${debt.person}` }]
  })]
}

export const inMonth = <T extends { date: DateStr }>(records: T[], month: string) => records.filter((r) => r.date.startsWith(`${month}-`))

export interface YearTotals {
  months: { month: string; cents: number }[]
  total: number
  /** Prosjek završenih mjeseci koji imaju unose, tek kad su barem dva. */
  average?: number
}

/** Troškovi ili prihodi godine po mjesecima. */
export function sumYear(entries: LedgerEntry[], year: string, kind: MoneyKind, today: DateStr): YearTotals {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    const own = inMonth(entries, month)
    return { month, cents: sumMonth(own)[kind], used: own.length > 0 }
  })
  // Mjesec koji još traje spustio bi prosjek.
  const finished = months.filter((m) => m.used && m.month < today.slice(0, 7))
  const sum = (list: { cents: number }[]) => list.reduce((a, m) => a + m.cents, 0)
  return {
    months: months.map(({ month, cents }) => ({ month, cents })),
    total: sum(months),
    ...(finished.length > 1 && { average: Math.round(sum(finished) / finished.length) }),
  }
}

/** Unosi po danima: najnoviji dan prvi, a u danu zadnji upisani prvi. */
export function groupByDay<T extends Pick<MoneyEntry, 'date' | 'createdAt'>>(entries: T[]): { date: string; entries: T[] }[] {
  const days = new Map<string, T[]>()
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  for (const entry of sorted) days.set(entry.date, [...(days.get(entry.date) ?? []), entry])
  return [...days].map(([date, list]) => ({ date, entries: list }))
}

/** Udio u postocima; i najmanji trošak ostaje vidljiv kao "<1". */
export function formatShare(part: number, whole: number): string {
  const percent = (part / whole) * 100
  return `${percent < 1 ? '<1' : Math.round(percent)} %`
}
