import type { Deal, DealKind, Shade } from '../data/types'
import { formatShort, type DateStr } from './dates'
import { plain } from './search'

export const DEAL_KINDS: { kind: DealKind; name: string; shade: Shade; icon: 'pen' | 'gift' | 'star' }[] = [
  { kind: 'mine', name: 'Obećala sam', shade: 5, icon: 'pen' },
  { kind: 'theirs', name: 'Obećano mi je', shade: 6, icon: 'gift' },
  { kind: 'both', name: 'Zajedno', shade: 4, icon: 'star' },
]
export const dealLook = (kind: DealKind) => DEAL_KINDS.find((k) => k.kind === kind)!

/** Neispunjeni: s najbližim rokom prvi, zatim bez roka, od najnovijeg. */
export const openDeals = (deals: Deal[]): Deal[] =>
  deals.filter((d) => !d.doneDate).sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.createdAt - a.createdAt)

/** Ispunjeni, zadnji prvi. */
export const doneDeals = (deals: Deal[]): Deal[] =>
  deals.filter((d) => d.doneDate).sort((a, b) => b.doneDate!.localeCompare(a.doneDate!) || b.updatedAt - a.updatedAt)

/** Rok riječima, isto za dogovore i dugove. */
export const dueText = (due: DateStr, today: DateStr) => (due === today ? 'rok je danas' : due < today ? 'rok je prošao' : `rok ${formatShort(due, today)}`)

/** Ranije upisana imena koja odgovaraju upisanom, zadnja prva i svako jednom. */
export function suggestedPeople(deals: Deal[], typed: string): string[] {
  const names = new Map<string, string>()
  for (const { person } of [...deals].sort((a, b) => b.createdAt - a.createdAt)) if (person && !names.has(plain(person))) names.set(plain(person), person)
  const query = plain(typed.trim())
  return [...names].filter(([key, name]) => key.includes(query) && name !== typed.trim()).map(([, name]) => name).slice(0, 8)
}
