import type { MoneyKind } from '../../data/types'

export const KINDS: { kind: MoneyKind; one: string; many: string }[] = [
  { kind: 'expense', one: 'Trošak', many: 'Troškovi' },
  { kind: 'income', one: 'Prihod', many: 'Prihodi' },
]
export const kindNames = (kind: MoneyKind) => KINDS.find((k) => k.kind === kind)!
