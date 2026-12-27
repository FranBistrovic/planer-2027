import type { MoneyEntry, MoneyKind } from '../data/types'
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
export function sumMonth(entries: MoneyEntry[]): MonthTotals {
  const totals: Record<MoneyKind, number> = { income: 0, expense: 0 }
  const byCategory = new Map<string, number>()
  for (const { kind, amountCents, categoryId } of entries) {
    totals[kind] += amountCents
    if (kind === 'expense') byCategory.set(categoryId, (byCategory.get(categoryId) ?? 0) + amountCents)
  }
  const spending = [...byCategory].map(([categoryId, cents]) => ({ categoryId, cents })).sort((a, b) => b.cents - a.cents)
  return { ...totals, left: totals.income - totals.expense, spending }
}

/** Prihodi manje troškovi do uključivo `today`, u centima. Budući unosi čekaju svoj dan. */
export function sumUntil(entries: MoneyEntry[], today: DateStr): number {
  // Pogrešno upisana godina s pet znamenaka duži je tekst i uvijek je u budućnosti.
  const reached = entries.filter(({ date }) => date.length === today.length && date <= today)
  return reached.reduce((sum, { kind, amountCents }) => sum + (kind === 'income' ? amountCents : -amountCents), 0)
}

/** Unosi po danima: najnoviji dan prvi, a u danu zadnji upisani prvi. */
export function groupByDay(entries: MoneyEntry[]): { date: string; entries: MoneyEntry[] }[] {
  const days = new Map<string, MoneyEntry[]>()
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  for (const entry of sorted) days.set(entry.date, [...(days.get(entry.date) ?? []), entry])
  return [...days].map(([date, list]) => ({ date, entries: list }))
}

/** Udio u postocima; i najmanji trošak ostaje vidljiv kao "<1". */
export function formatShare(part: number, whole: number): string {
  const percent = (part / whole) * 100
  return `${percent < 1 ? '<1' : Math.round(percent)} %`
}
