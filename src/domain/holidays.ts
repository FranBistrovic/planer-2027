import { addDays, type DateStr } from './dates'

export interface Holiday {
  /** Kratak naziv koji stane u dan kalendara. */
  name: string
  fullName?: string
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Uskrs po gregorijanskom kalendaru (Meeus, Jones i Butcher). */
export function easter(year: number): DateStr {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3)
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return `${String(year).padStart(4, '0')}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`
}

const FIXED: [day: string, holiday: Holiday][] = [
  ['01-01', { name: 'Nova godina' }],
  ['01-06', { name: 'Bogojavljenje', fullName: 'Bogojavljenje ili Sveta tri kralja' }],
  ['05-01', { name: 'Praznik rada' }],
  ['05-30', { name: 'Dan državnosti' }],
  ['06-22', { name: 'Dan antifašističke borbe' }],
  ['08-05', { name: 'Dan pobjede', fullName: 'Dan pobjede i domovinske zahvalnosti i Dan hrvatskih branitelja' }],
  ['08-15', { name: 'Velika Gospa' }],
  ['11-01', { name: 'Svi sveti' }],
  ['11-18', { name: 'Dan sjećanja', fullName: 'Dan sjećanja na žrtve Domovinskog rata i Dan sjećanja na žrtvu Vukovara i Škabrnje' }],
  ['12-25', { name: 'Božić' }],
  ['12-26', { name: 'Sveti Stjepan' }],
]

const cache = new Map<string, Map<DateStr, Holiday>>()

/** Blagdani godine "YYYY", redom po datumu. */
export function holidaysOf(year: string): Map<DateStr, Holiday> {
  let found = cache.get(year)
  if (!found) {
    const sunday = easter(Number(year))
    const all: [DateStr, Holiday][] = [
      ...FIXED.map(([day, holiday]): [DateStr, Holiday] => [`${year}-${day}`, holiday]),
      [sunday, { name: 'Uskrs' }],
      [addDays(sunday, 1), { name: 'Uskrsni ponedjeljak' }],
      [addDays(sunday, 60), { name: 'Tijelovo' }],
    ]
    found = new Map(all.sort(([a], [b]) => (a < b ? -1 : 1)))
    cache.set(year, found)
  }
  return found
}

export const holidayOn = (date: DateStr) => holidaysOf(date.slice(0, 4)).get(date)
