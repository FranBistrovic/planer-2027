import { db, type PlannerDb } from '../data/db'
import type { MedicationSlot, PaidTrip, PlaceId, Recurrence, Season, Timestamp } from '../data/types'
import { formatFull, formatMoment, toDateStr, today } from '../domain/dates'
import { seasonName } from '../domain/cinema'
import { dealLook } from '../domain/deals'
import { formatMoney } from '../domain/money'
import { partLabel, WEEKDAYS_SHORT } from '../domain/medications'
import { countOf, formatNumber } from '../domain/numbers'
import { placeName } from '../domain/places'
import { formatDuration } from '../domain/sleep'
import { studyKindName } from '../domain/study'
import type { Table } from 'dexie'
import type { BACKUP_TABLES } from '../data/backupFormat'
import type { Conflict, Plain } from './engine'

/** Zapisi planera riječima, za usporedbu dviju verzija. */

type TableName = (typeof BACKUP_TABLES)[number]
type RecordOf<K extends TableName> = PlannerDb[K] extends Table<infer T, infer _> ? T : never
/** Nazivi zapisa na koje se drugi zapisi pozivaju. */
export type Names = Map<string, string>
type Show<T> = (value: T, names: Names) => string
/** Polja koja korisnica ne unosi. Slika se prikazuje posebno. */
type Internal = 'id' | 'createdAt' | 'updatedAt' | 'data' | 'mime' | 'order' | 'eventId' | 'occurrenceDate' | 'isTraining' | 'isStudy' | 'firstUsedAt' | 'lastBackupAt' | 'theme' | 'reduceTransparency'
/** Novo polje u `types.ts` bez opisa ovdje ne prolazi provjeru tipova. */
type Fields<T> = { [F in Exclude<keyof T, Internal>]-?: [label: string, show: Show<NonNullable<T[F]>>] }

interface Kind<T> {
  /** Nominativ i nastavak pridjeva: "Bilješka je promijenjena". */
  name: string
  ending: '' | 'a' | 'o'
  fields: Fields<T>
}

const text = (value: string) => value
const pick = <T extends string>(names: Record<T, string>) => (value: T) => names[value]
const linked: Show<string> = (id, names) => names.get(id) ?? 'obrisano'
const list = (values: string[]) => values.join(', ')
const stars = (rating: number) => countOf(rating, 'zvjezdica', 'zvjezdice', 'zvjezdica')
const shade = (n: number) => `${n}. nijansa`
const minutes = formatDuration
const days = (values: string[]) => list(values.map(formatFull))

const recurrence = ({ freq, until }: Recurrence) =>
  ({ daily: 'svaki dan', weekly: 'svaki tjedan', monthly: 'svaki mjesec', yearly: 'svake godine' })[freq] + (until ? `, do ${formatFull(until)}` : '')
const trip = ({ cents, arrival, departure }: PaidTrip) =>
  list(['da', cents !== undefined && formatMoney(cents), arrival && `dolazak ${formatFull(arrival)}`, departure && `odlazak ${formatFull(departure)}`].filter((v) => typeof v === 'string'))
const season = (s: Season) => [seasonName(s), s.watchedDate && formatFull(s.watchedDate), s.rating && stars(s.rating)].filter(Boolean).join(', ')
const slot = ({ part, time }: MedicationSlot) => partLabel(part) + (time ? ` u ${time}` : '')

const KINDS: { [K in TableName]: Kind<RecordOf<K>> } = {
  sleep: { name: 'San', ending: '', fields: { date: ['Dan', formatFull], bedTime: ['Odlazak na spavanje', text], wakeTime: ['Buđenje', text] } },
  drinks: { name: 'Čaša vode', ending: 'a', fields: { date: ['Dan', formatFull], ml: ['Količina', (n) => `${formatNumber(n)} ml`] } },
  workouts: { name: 'Trening', ending: '', fields: {
    type: ['Vrsta', text], date: ['Dan', formatFull], durationMin: ['Trajanje', minutes],
    intensity: ['Intenzitet', (n) => ['Lagano', 'Umjereno', 'Snažno'][n - 1]], note: ['Bilješka', text],
  } },
  dayNotes: { name: 'Bilješka', ending: 'a', fields: { date: ['Dan', formatFull], text: ['Tekst', text] } },
  events: { name: 'Događaj', ending: '', fields: {
    title: ['Naziv', text], date: ['Dan', formatFull], endDate: ['Završava', formatFull], startTime: ['Od', text], endTime: ['Do', text],
    categoryId: ['Kategorija', linked], studyKind: ['Vrsta', (kind) => studyKindName(kind)!], recurrence: ['Ponavljanje', recurrence],
    excludedDates: ['Preskočeni dani', days], note: ['Bilješka', text],
  } },
  categories: { name: 'Kategorija', ending: 'a', fields: { name: ['Naziv', text], shade: ['Boja', shade], icon: ['Ikona', text] } },
  tasks: { name: 'Obaveza', ending: 'a', fields: {
    title: ['Naziv', text], categoryId: ['Kategorija', linked], date: ['Dan', formatFull], time: ['Vrijeme', text], doneDate: ['Gotovo', formatFull], note: ['Bilješka', text],
  } },
  books: { name: 'Knjiga', ending: 'a', fields: {
    title: ['Naslov', text], author: ['Autor', text], status: ['Stanje', pick({ reading: 'Čitam', read: 'Na polici' })], totalPages: ['Broj stranica', formatNumber],
    finishedDate: ['Pročitano', formatFull], rating: ['Ocjena', stars], impression: ['Dojam', text], quotes: ['Citati', (quotes) => quotes.map((q) => `„${q}”`).join('\n')], coverShade: ['Boja korica', shade],
  } },
  bookPages: { name: 'Zapis o čitanju', ending: '', fields: { bookId: ['Knjiga', linked], date: ['Dan', formatFull], pages: ['Stranice', formatNumber] } },
  covers: { name: 'Naslovnica', ending: 'a', fields: { bookId: ['Knjiga', linked] } },
  wishes: { name: 'Želja', ending: 'a', fields: {
    title: ['Naziv', text], kind: ['Vrsta', pick({ travel: 'Putovanje', thing: 'Stvar' })], priceCents: ['Cijena', formatMoney], url: ['Poveznica', text],
    fulfilledDate: ['Ostvareno', formatFull], paid: ['Uplaćeno', trip], shade: ['Boja', shade], note: ['Bilješka', text],
  } },
  wishImages: { name: 'Slika želje', ending: 'a', fields: { wishId: ['Želja', linked] } },
  watched: { name: 'Naslov u Kinu', ending: '', fields: {
    title: ['Naslov', text], kind: ['Vrsta', pick({ film: 'Film', series: 'Serija' })], watchedDate: ['Gledano', formatFull], rating: ['Ocjena', stars],
    seasons: ['Sezone', (seasons) => seasons.map(season).join('\n')], place: ['Gdje', pick({ cinema: 'U kinu', home: 'Kod kuće' })],
    alone: ['Bez društva', () => 'da'], companions: ['Društvo', list], impression: ['Dojam', text], shade: ['Boja', shade],
  } },
  posters: { name: 'Plakat', ending: '', fields: { watchedId: ['Naslov', linked] } },
  moneyEntries: { name: 'Unos u Novcu', ending: '', fields: {
    kind: ['Vrsta', pick({ expense: 'Trošak', income: 'Prihod' })], amountCents: ['Iznos', formatMoney], date: ['Dan', formatFull], categoryId: ['Kategorija', linked], place: ['Mjesto', placeName], note: ['Bilješka', text],
  } },
  moneyPlaces: { name: 'Stanje novca', ending: 'o', fields: { baseCents: ['Početno stanje', formatMoney] } },
  moneyTransfers: { name: 'Premještanje novca', ending: 'o', fields: {
    from: ['S mjesta', placeName], to: ['Na mjesto', placeName], amountCents: ['Iznos', formatMoney], date: ['Dan', formatFull], note: ['Bilješka', text],
  } },
  debts: { name: 'Dug', ending: '', fields: {
    person: ['Osoba', text], direction: ['Vrsta', pick({ owe: 'Dugujem', lent: 'Duguju mi' })], amountCents: ['Iznos', formatMoney], date: ['Dan', formatFull],
    dueDate: ['Rok', formatFull], place: ['Mjesto', placeName], note: ['Bilješka', text],
  } },
  repayments: { name: 'Povrat duga', ending: '', fields: {
    debtId: ['Dug', linked], amountCents: ['Iznos', formatMoney], date: ['Dan', formatFull], place: ['Mjesto', placeName], categoryId: ['Kategorija', linked],
  } },
  deals: { name: 'Dogovor', ending: '', fields: {
    title: ['Što', text], kind: ['Vrsta', (kind) => dealLook(kind).name], person: ['S kim', text], dueDate: ['Rok', formatFull], doneDate: ['Ispunjeno', formatFull], note: ['Bilješka', text],
  } },
  moneyCategories: { name: 'Kategorija u Novcu', ending: 'a', fields: {
    name: ['Naziv', text], kind: ['Vrsta', pick({ expense: 'Trošak', income: 'Prihod' })], shade: ['Boja', shade], icon: ['Ikona', text],
  } },
  medications: { name: 'Lijek', ending: '', fields: { name: ['Naziv', text], note: ['Bilješka', text] } },
  medicationPlans: { name: 'Raspored lijeka', ending: '', fields: {
    medicationId: ['Lijek', linked], from: ['Vrijedi od', (d) => (d > '1900' ? formatFull(d) : 'početka')], state: ['Stanje', pick({ active: 'Uzima se', paused: 'Pauza', archived: 'Arhiva' })],
    kind: ['Uzimanje', pick({ scheduled: 'Po rasporedu', asNeeded: 'Po potrebi' })], amount: ['Količina', text], slots: ['Doba dana', (slots) => list(slots.map(slot))],
    days: ['Dani', (values) => list(values.map((d) => WEEKDAYS_SHORT[d]))], start: ['Početak', formatFull], end: ['Kraj', formatFull],
  } },
  medicationIntakes: { name: 'Uzimanje lijeka', ending: 'o', fields: {
    medicationId: ['Lijek', linked], date: ['Dan', formatFull], part: ['Doba dana', partLabel], time: ['Vrijeme', text], amount: ['Količina', text],
  } },
  steps: { name: 'Broj koraka', ending: '', fields: { date: ['Dan', formatFull], count: ['Koraci', formatNumber] } },
  moods: { name: 'Raspoloženje', ending: 'o', fields: {
    date: ['Dan', formatFull], score: ['Raspoloženje', (n) => ['Loše', 'Slabo', 'Onako', 'Dobro', 'Odlično'][n - 1]], text: ['Bilješka', text],
  } },
  goals: { name: 'Dnevni ciljevi', ending: '', fields: {
    from: ['Vrijede od', (d) => (d > '1900' ? formatFull(d) : 'početka')], sleepGoalMin: ['San', minutes], waterGoalMl: ['Voda', (n) => `${formatNumber(n)} ml`], stepGoal: ['Koraci', formatNumber],
  } },
  settings: { name: 'Ime ili stanje računa', ending: 'o', fields: { name: ['Ime', text], accountBaseCents: ['Početno stanje računa', formatMoney] } },
}

/** Dva tipa s množinom ili složenim nazivom imaju svoj oblik. */
const changed = (table: TableName) => (table === 'goals' ? 'Dnevni ciljevi su promijenjeni' : `${KINDS[table].name} je promijenjen${KINDS[table].ending}`)

export const conflictMessage = (conflicts: Conflict[]) =>
  conflicts.length === 1 ? `${changed(conflicts[0].table)} na oba uređaja` : 'Više zapisa promijenjeno je na oba uređaja'

export interface Difference {
  label: string
  /** `undefined` kad verzija to polje nema. */
  current?: string
  saved?: string
}

const fieldsOf = (table: TableName) => Object.entries(KINDS[table].fields) as [string, [string, Show<unknown>]][]

function show(table: TableName, record: Plain | undefined, field: string, names: Names): string | undefined {
  const value = record?.[field]
  if (value === undefined || (Array.isArray(value) && !value.length)) return undefined
  return fieldsOf(table).find(([f]) => f === field)![1][1](value, names)
}

/** Samo polja po kojima se verzije razlikuju. */
export const differences = (table: TableName, current: Plain | undefined, saved: Plain, names: Names): Difference[] =>
  fieldsOf(table).map(([field, [label]]) => ({ label, current: show(table, current, field, names), saved: show(table, saved, field, names) }))
    .filter((d) => d.current !== d.saved)

/** "Obaveza „Kupiti kruh”", "Bilješka, 14. ožujka 2027." */
export function subject({ table, record }: Conflict, names: Names): string {
  const { name } = KINDS[table]
  const link = fieldsOf(table).find(([, [, format]]) => format === linked)?.[0]
  const title = (record.title ?? record.name ?? record.person ?? (table === 'moneyPlaces' ? placeName(record.id as PlaceId) : undefined) ?? (record.categoryId ? undefined : link && names.get(record[link] as string))) as string | undefined
  const date = (record.date ?? undefined) as string | undefined
  return table !== 'settings' && title ? `${name} „${title}”` : date ? `${name}, ${formatFull(date)}` : name
}

/** "danas u 14:32", inače puni datum. */
export const formatWhen = (at: Timestamp) => {
  const full = formatMoment(at)
  return toDateStr(new Date(at)) === today() ? `danas ${full.slice(full.indexOf('u '))}` : full
}

export async function loadNames(): Promise<Names> {
  const records: { id: string; name?: string; title?: string; person?: string }[] = (await Promise.all(
    [db.categories, db.moneyCategories, db.medications, db.books, db.wishes, db.watched, db.debts].map((t) => (t as Table).toArray()))).flat()
  return new Map(records.map((r) => [r.id, r.name ?? r.title ?? r.person ?? '']))
}
