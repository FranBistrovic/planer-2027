import type { PaidTrip, Wish } from '../data/types'
import { diffDays, formatRange, type DateStr } from './dates'
import { countOf } from './numbers'

/** Samo web-adrese smiju postati poveznica, i pri unosu i pri uvozu kopije. */
export function isWebUrl(text: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(text).protocol)
  } catch {
    return false
  }
}

/**
 * Upisana poveznica kao potpuna adresa; bez početka dobiva "https://".
 * `undefined` ako to nije web-adresa.
 */
export function parseUrl(text: string): string | undefined {
  const typed = text.trim()
  // Iza naziva protokola ne stoji broj, a iza domene može: "primjer.hr:8080".
  const url = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(typed) ? typed : `https://${typed}`
  return isWebUrl(url) && new URL(url).hostname.includes('.') ? new URL(url).href : undefined
}

/** Naziv stranice za gumb: bez "www." i puta. */
export const siteName = (url: string) => new URL(url).hostname.replace(/^www\./, '')

/** Neostvarene prve, od najnovije; zatim ostvarene, zadnja ostvarena prva. */
export const sortWishes = (wishes: Wish[]) => [...wishes].sort((a, b) =>
  Number(!!a.fulfilledDate) - Number(!!b.fulfilledDate)
  || (b.fulfilledDate ?? '').localeCompare(a.fulfilledDate ?? '')
  || b.createdAt - a.createdAt)

/** Podaci o uplati; samo ih putovanja imaju, pa želja premještena u Stvari ne ulazi u kalendar. */
export const paidTrip = (wish: Wish): PaidTrip | undefined => (wish.kind === 'travel' ? wish.paid : undefined)

/** Poruka o neispravnom unosu ili `undefined`. */
export const tripError = ({ arrival, departure }: PaidTrip) =>
  arrival && departure && departure < arrival ? 'Odlazak ne može biti prije dolaska.' : undefined

/** "12. – 16. 3. 2027.", a samo s jednim datumom "od" ili "do". */
export function tripDates({ arrival, departure }: PaidTrip): string | undefined {
  if (arrival && departure) return formatRange(arrival, departure)
  if (arrival) return `od ${formatRange(arrival, arrival)}`
  if (departure) return `do ${formatRange(departure, departure)}`
}

/** "4 noći"; samo ako su poznata oba datuma. */
export function tripNights({ arrival, departure }: PaidTrip): string | undefined {
  if (!arrival || !departure) return undefined
  const nights = diffDays(arrival, departure)
  return nights > 0 ? countOf(nights, 'noć', 'noći', 'noći') : 'bez noćenja'
}

/** Putovanje u kalendaru: čita se iz želje i nigdje se ne sprema. */
export interface Trip {
  wishId: string
  title: string
  start: DateStr
  end: DateStr
  dates: string
}

/** Uplaćena putovanja s barem jednim datumom, po dolasku. */
export function tripsOf(wishes: Wish[]): Trip[] {
  return wishes.flatMap((wish) => {
    const paid = paidTrip(wish)
    const start = paid?.arrival ?? paid?.departure
    if (!paid || !start) return []
    return { wishId: wish.id, title: wish.title, start, end: paid.departure ?? start, dates: tripDates(paid)! }
  }).sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title, 'hr'))
}
