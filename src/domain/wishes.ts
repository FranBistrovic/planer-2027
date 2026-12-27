import type { Wish } from '../data/types'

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
