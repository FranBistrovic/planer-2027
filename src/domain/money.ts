import { formatNumber } from './numbers'

/** Gornja granica iznosa u centima; štiti od pogrešnog upisa. */
export const MAX_CENTS = 1_000_000_000

/**
 * Upisani iznos u centima: "12,50", "12.5", "1.234" (tisuću) i "1.234,56".
 * `undefined` ako to nije iznos s najviše dvije decimale. Računa se s cijelim
 * brojevima, bez decimalnog zapisa, pa nema zaokruživanja.
 */
export function parseCents(text: string): number | undefined {
  const compact = text.replace(/[\s€]/g, '')
  const grouped = /^[1-9]\d{0,2}(\.\d{3})+(,\d{1,2})?$/.test(compact)
  const [, whole, decimals = ''] = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(grouped ? compact.replaceAll('.', '') : compact) ?? []
  if (whole === undefined) return undefined
  const cents = Number(whole) * 100 + Number(decimals.padEnd(2, '0'))
  return cents <= MAX_CENTS ? cents : undefined
}

const MINUS = /^\s*[-−–]/
export const hasMinus = (text: string) => MINUS.test(text)
export const toggleMinus = (text: string) => (hasMinus(text) ? text.replace(MINUS, '') : `−${text}`)

/** Kao `parseCents`, ali iznos može biti i ispod nule. */
export function parseSignedCents(text: string): number | undefined {
  const cents = parseCents(text.replace(MINUS, ''))
  return cents && hasMinus(text) ? -cents : cents
}

/** Iznos bez oznake valute; centi se pišu samo ako ih ima: "1.250" i "89,90". */
export function formatAmount(cents: number): string {
  const rest = cents % 100
  return formatNumber(Math.floor(cents / 100)) + (rest ? `,${String(rest).padStart(2, '0')}` : '')
}

export const formatEuro = (cents: number) => `${formatAmount(cents)}\u00a0€`

/** Iznos u Novcu, uvijek s dvije decimale: "1.250,00 €". Minus ima samo negativan iznos. */
export const formatMoney = (cents: number) =>
  `${cents < 0 ? '−' : ''}${formatNumber(Math.floor(Math.abs(cents) / 100))},${String(Math.abs(cents) % 100).padStart(2, '0')}\u00a0€`

/** Iznos s predznakom i kad je pozitivan; nula ga nema. */
export const formatSigned = (cents: number) => `${cents > 0 ? '+' : ''}${formatMoney(cents)}`
