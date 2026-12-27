/** Lokalni datum "YYYY-MM-DD". Nikad ne prolazi kroz UTC pretvorbu. */
export type DateStr = string

const WEEKDAYS = ['Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota', 'Nedjelja']
const MONTHS = ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac']
const MONTHS_GENITIVE = ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca']
const MONTHS_LOCATIVE = ['siječnju', 'veljači', 'ožujku', 'travnju', 'svibnju', 'lipnju', 'srpnju', 'kolovozu', 'rujnu', 'listopadu', 'studenome', 'prosincu']

const pad = (n: number, length = 2) => String(n).padStart(length, '0')

/** Podne umjesto ponoći: pomak ljetnog vremena tada ne može promijeniti datum. */
function toDate(year: number, month: number, day: number): Date {
  const d = new Date(2000, 0, 1, 12)
  d.setFullYear(year, month - 1, day)
  return d
}

const parts = (date: DateStr) => date.split('-').map(Number) as [number, number, number]

export function toDateStr(d: Date): DateStr {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const today = (): DateStr => toDateStr(new Date())

/** Trenutačno lokalno vrijeme "HH:mm". */
export function timeNow(): string {
  const now = new Date()
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

export function isDateStr(value: string | undefined): value is DateStr {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDateStr(toDate(...parts(value))) === value
}

export const isMonthStr = (value: string | undefined): value is string => isDateStr(`${value}-01`)

export const isYearStr = (value: string | undefined): value is string => !!value && /^\d{4}$/.test(value)

export function addDays(date: DateStr, days: number): DateStr {
  const [y, m, d] = parts(date)
  return toDateStr(toDate(y, m, d + days))
}

/** Broj dana od `a` do `b`. */
export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((toDate(...parts(b)).getTime() - toDate(...parts(a)).getTime()) / 86_400_000)
}

/** Broj kalendarskih mjeseci od `a` do `b`, bez obzira na dan. */
export function diffMonths(a: DateStr, b: DateStr): number {
  const [y1, m1] = parts(a)
  const [y2, m2] = parts(b)
  return (y2 - y1) * 12 + m2 - m1
}

/** `month` je "YYYY-MM". */
export function addMonths(month: string, count: number): string {
  const [y, m] = parts(month)
  return toDateStr(toDate(y, m + count, 1)).slice(0, 7)
}

/** 0 = ponedjeljak, 6 = nedjelja. */
export function weekdayIndex(date: DateStr): number {
  return (toDate(...parts(date)).getDay() + 6) % 7
}

export const startOfWeek = (date: DateStr): DateStr => addDays(date, -weekdayIndex(date))

export function formatDay(date: DateStr): string {
  const [, m, d] = parts(date)
  return `${WEEKDAYS[weekdayIndex(date)]}, ${d}. ${MONTHS_GENITIVE[m - 1]}`
}

/** "Čet". */
export const weekdayShort = (date: DateStr) => WEEKDAYS[weekdayIndex(date)].slice(0, 3)

/** Naziv mjeseca bez godine; `month` je "YYYY-MM". */
export const monthName = (month: string) => MONTHS[parts(month)[1] - 1]

/** "14. 1.", a s godinom samo ako nije ista kao u `reference`. */
export function formatShort(date: DateStr, reference: DateStr): string {
  const [y, m, d] = parts(date)
  return `${d}. ${m}.${y === parts(reference)[0] ? '' : ` ${y}.`}`
}

/** "12. – 16. 3. 2027.", a mjesec i godina ponavljaju se samo ako nisu isti. */
export function formatRange(from: DateStr, to: DateStr): string {
  const [y1, m1, d1] = parts(from)
  const [y2, m2, d2] = parts(to)
  const end = `${d2}. ${m2}. ${y2}.`
  if (from === to) return end
  return `${d1}.${y1 === y2 && m1 === m2 ? '' : ` ${m1}.`}${y1 === y2 ? '' : ` ${y1}.`} – ${end}`
}

/** "14. siječnja 2027." */
export function formatFull(date: DateStr): string {
  const [y, m, d] = parts(date)
  return `${d}. ${MONTHS_GENITIVE[m - 1]} ${y}.`
}

/** Trenutak prema lokalnom satu: "14. siječnja 2027. u 10:00". */
export function formatMoment(timestamp: number): string {
  const d = new Date(timestamp)
  return `${d.getDate()}. ${MONTHS_GENITIVE[d.getMonth()]} ${d.getFullYear()}. u ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatMonth(month: string): string {
  const [y, m] = parts(month)
  return `${MONTHS[m - 1]} ${y}.`
}

/** "U siječnju"; `month` je "YYYY-MM". */
export const inMonth = (month: string) => `U ${MONTHS_LOCATIVE[parts(month)[1] - 1]}`

/** Svi dani mjeseca "YYYY-MM", redom. */
export function datesOfMonth(month: string): DateStr[] {
  const [y, m] = parts(month)
  const count = toDate(y, m + 1, 0).getDate()
  return Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`)
}

/** Raspon tjedna i godina ili godine u koje pada. */
export function formatWeek(monday: DateStr): { range: string; years: string } {
  const [y1, m1, d1] = parts(monday)
  const [y2, m2, d2] = parts(addDays(monday, 6))
  const start = m1 === m2 ? `${d1}.` : `${d1}. ${MONTHS_GENITIVE[m1 - 1]}`
  return {
    range: `${start} – ${d2}. ${MONTHS_GENITIVE[m2 - 1]}`,
    years: y1 === y2 ? `${y1}.` : `${y1}./${y2}.`,
  }
}
