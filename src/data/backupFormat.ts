import type { Table } from 'dexie'
import { z } from 'zod'
import { addDays } from '../domain/dates'
import { MAX_STEPS } from '../domain/steps'
import { isWebUrl } from '../domain/wishes'
import type { PlannerDb } from './db'
import { accountPlace, defaultMoneyCategories, shelved, splitGoals, studyCategory, type SettingsV2 } from './defaults'
import type { Book, Category, Settings, Timestamp } from './types'

/** Sve tablice osim stanja prije uvoza, koje ostaje samo na uređaju. */
type TableName = Exclude<
  { [K in keyof PlannerDb]: PlannerDb[K] extends { bulkAdd: unknown } ? K : never }[keyof PlannerDb],
  // Zadnje tri Dexie Cloud dodaje tipu svake Dexie baze, a planer ih nema.
  'importBackup' | 'members' | 'realms' | 'roles'
>
type RecordOf<K extends TableName> = PlannerDb[K] extends Table<infer T, infer _> ? T : never

/** Zapisi po tablicama, u obliku u kojem stoje u bazi. */
export type TableData = Record<string, object[]>

export interface Backup {
  schemaVersion: number
  exportedAt: Timestamp
  data: TableData
}

const APP = 'planer-2027'

/**
 * Tablice koje je dodala pojedina verzija sheme. Nova verzija dobiva svoj redak, a
 * ako njezina migracija mijenja zapise, isti posao ovdje radi `upgrade`.
 */
const VERSIONS: { version: number; tables: TableName[]; upgrade?: (data: TableData) => void }[] = [
  {
    version: 1,
    tables: ['sleep', 'drinks', 'workouts', 'dayNotes', 'events', 'categories', 'tasks', 'books', 'covers', 'settings'],
  },
  { version: 2, tables: ['medications', 'medicationPlans', 'medicationIntakes'] },
  {
    version: 3,
    tables: ['steps', 'moods', 'goals'],
    upgrade: (data) => {
      const split = (data.settings as SettingsV2[]).map(splitGoals)
      data.settings = split.map((s) => s.settings)
      data.goals = split.map((s) => s.goals)
    },
  },
  {
    version: 4,
    tables: [],
    upgrade: (data) => {
      const categories = data.categories as Category[]
      const study = studyCategory(categories, Date.now())
      const known = categories.some((c) => c.id === study.id)
      data.categories = known ? categories.map((c) => (c.id === study.id ? study : c)) : [...categories, study]
    },
  },
  {
    version: 5,
    tables: ['bookPages'],
    upgrade: (data) => { data.books = (data.books as Book[]).map(shelved) },
  },
  { version: 6, tables: ['wishes', 'wishImages'] },
  {
    version: 7,
    tables: ['moneyEntries', 'moneyCategories'],
    upgrade: (data) => { data.moneyCategories = defaultMoneyCategories(Date.now()) },
  },
  { version: 8, tables: ['watched', 'posters'] },
  {
    version: 9,
    tables: ['moneyPlaces', 'moneyTransfers', 'debts', 'repayments', 'deals'],
    upgrade: (data) => { data.moneyPlaces = (data.settings as Settings[]).flatMap(accountPlace) },
  },
]
export const BACKUP_VERSION = VERSIONS.at(-1)!.version

const id = z.string().min(1)
// Polje za datum u nekim preglednicima prima i godinu s više od četiri znamenke.
const date = z.string().refine((v) => /^\d{4,6}-\d{2}-\d{2}$/.test(v) && addDays(v, 0) === v)
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const timestamp = z.number().min(0).max(8.64e15)
const pages = z.int().min(1)
const amount = z.number().nonnegative()
const text = z.string()
const shade = z.literal([1, 2, 3, 4, 5, 6])
const part = z.enum(['morning', 'noon', 'afternoon', 'evening'])
const moneyKind = z.enum(['expense', 'income'])
const place = z.enum(['account', 'wallet', 'other'])
const cents = z.int().min(1)
const rating = z.int().min(1).max(5)
const stamps = { createdAt: timestamp, updatedAt: timestamp }

const bytes = z.string().transform((value, context) => {
  try {
    return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)).buffer
  } catch {
    context.addIssue('base64')
    return z.NEVER
  }
})

/** Nepoznato polje ostaje u zapisu, da se pri uvozu ništa ne izgubi bez traga. */
const record = z.looseObject

/** Oblik zapisa u trenutačnoj shemi. */
const RECORDS = {
  sleep: record({ date, bedTime: time, wakeTime: time, updatedAt: timestamp }),
  drinks: record({ id, date, ml: amount, ...stamps }),
  workouts: record({
    id, date, type: text, durationMin: amount, intensity: z.literal([1, 2, 3]),
    note: text.optional(), eventId: id.optional(), occurrenceDate: date.optional(), ...stamps,
  }),
  dayNotes: record({ date, text, updatedAt: timestamp }),
  events: record({
    id, title: text, date, endDate: date.optional(), startTime: time.optional(), endTime: time.optional(),
    categoryId: id, note: text.optional(),
    recurrence: record({ freq: z.enum(['daily', 'weekly', 'monthly', 'yearly']), until: date.optional() }).optional(),
    studyKind: z.enum(['lecture', 'exercise', 'exam']).optional(), excludedDates: z.array(date), updatedAt: timestamp,
  }),
  categories: record({
    id, name: text, shade, icon: text, order: z.number(), isTraining: z.boolean(), isStudy: z.boolean().optional(),
    updatedAt: timestamp,
  }),
  tasks: record({
    id, title: text, categoryId: id, date: date.optional(), time: time.optional(), note: text.optional(),
    doneDate: date.optional(), ...stamps,
  }),
  books: record({
    id, title: text, author: text.optional(), status: z.enum(['reading', 'read']), totalPages: pages.optional(), coverShade: shade, finishedDate: date.optional(),
    rating: z.number().min(1).max(5).optional(), impression: text.optional(), quotes: z.array(text), ...stamps,
  }),
  bookPages: record({ id, bookId: id, date, pages, ...stamps }),
  covers: record({ bookId: id, data: bytes, mime: text, updatedAt: timestamp }),
  wishes: record({
    id, kind: z.enum(['travel', 'thing']), title: text, note: text.optional(), url: text.refine(isWebUrl).optional(),
    priceCents: z.int().min(0).optional(), shade, fulfilledDate: date.optional(),
    paid: record({ cents: z.int().min(0).optional(), arrival: date.optional(), departure: date.optional() }).optional(), ...stamps,
  }),
  wishImages: record({ wishId: id, data: bytes, mime: text, updatedAt: timestamp }),
  moneyEntries: record({
    id, kind: moneyKind, amountCents: cents, date, categoryId: id, place: z.enum(['wallet', 'other']).optional(), note: text.optional(), ...stamps,
  }),
  moneyCategories: record({ id, name: text, kind: moneyKind, icon: text, shade, order: z.number(), updatedAt: timestamp }),
  moneyPlaces: record({ id: place, baseCents: z.int(), updatedAt: timestamp }),
  moneyTransfers: record({ id, from: place, to: place, amountCents: cents, date, note: text.optional(), ...stamps }).refine((t) => t.from !== t.to),
  debts: record({
    id, direction: z.enum(['owe', 'lent']), person: text, amountCents: cents, date, dueDate: date.optional(), note: text.optional(), place: place.optional(), ...stamps,
  }),
  repayments: record({ id, debtId: id, amountCents: cents, date, place: place.optional(), categoryId: id.optional(), ...stamps }),
  deals: record({
    id, kind: z.enum(['mine', 'theirs', 'both']), title: text, person: text.optional(), dueDate: date.optional(), note: text.optional(), doneDate: date.optional(), ...stamps,
  }),
  watched: record({
    id, kind: z.enum(['film', 'series']), title: text, watchedDate: date.optional(), rating: rating.optional(),
    seasons: z.array(record({ id, number: z.int().min(1).optional(), watchedDate: date.optional(), rating: rating.optional() })).min(1).optional(),
    place: z.enum(['cinema', 'home']).optional(), alone: z.literal(true).optional(), companions: z.array(text).optional(),
    impression: text.optional(), shade, ...stamps,
  }).refine((w) => (w.kind === 'series') === !!w.seasons),
  posters: record({ watchedId: id, data: bytes, mime: text, updatedAt: timestamp }),
  medications: record({ id, name: text, note: text.optional(), ...stamps }),
  medicationPlans: record({
    medicationId: id, from: date, state: z.enum(['active', 'paused', 'archived']), kind: z.enum(['scheduled', 'asNeeded']),
    amount: text.optional(), slots: z.array(record({ part, time: time.optional() })),
    days: z.array(z.int().min(0).max(6)).optional(), start: date, end: date.optional(), updatedAt: timestamp,
  }),
  medicationIntakes: record({
    id, medicationId: id, date, part: part.optional(), time: time.optional(), amount: text.optional(), ...stamps,
  }),
  steps: record({ date, count: z.int().min(0).max(MAX_STEPS), updatedAt: timestamp }),
  moods: record({ date, score: z.literal([1, 2, 3, 4, 5]), text: text.optional(), updatedAt: timestamp }),
  goals: record({ from: date, sleepGoalMin: amount, waterGoalMl: amount, stepGoal: amount, updatedAt: timestamp }),
  settings: record({
    id: z.literal('settings'), name: text.optional(),
    theme: z.enum(['sustav', 'svijetla', 'tamna']), reduceTransparency: z.boolean(),
    firstUsedAt: timestamp, lastBackupAt: timestamp.optional(), accountBaseCents: z.int().optional(), updatedAt: timestamp,
  }),
} satisfies { [K in TableName]: z.ZodType<RecordOf<K>> }

export const BACKUP_TABLES = Object.keys(RECORDS) as TableName[]

const KEYS: Partial<Record<TableName, string[]>> = {
  sleep: ['date'], dayNotes: ['date'], covers: ['bookId'], wishImages: ['wishId'], posters: ['watchedId'], medicationPlans: ['medicationId', 'from'],
  steps: ['date'], moods: ['date'], goals: ['from'],
}
/** Polja primarnog ključa. */
export const keyFields = (table: TableName) => KEYS[table] ?? ['id']

function hasUniqueKeys(table: TableName, records: object[]) {
  const keys = records.map((r) => JSON.stringify(keyFields(table).map((k) => (r as Record<string, unknown>)[k])))
  return new Set(keys).size === keys.length
}

const Tables = z.object(
  Object.fromEntries(BACKUP_TABLES.map((name) => [
    name,
    z.array(RECORDS[name] as z.ZodType<object>).refine((records) => hasUniqueKeys(name, records)),
  ])),
).refine((data) => data.settings.length === 1)

const Envelope = z.object({
  app: z.literal(APP),
  schemaVersion: z.int().min(1),
  exportedAt: timestamp,
  data: z.record(z.string(), z.array(z.looseObject({}))),
})

/** Dovodi podatke starije sheme na trenutačnu, istim koracima kao migracija baze. */
export function upgradeData(data: TableData, from: number): TableData {
  const result = { ...data }
  for (const { version, tables, upgrade } of VERSIONS) {
    if (version <= from) continue
    for (const table of tables) result[table] = []
    upgrade?.(result)
  }
  return result
}

const toBase64 = (buffer: ArrayBuffer) => {
  const source = new Uint8Array(buffer)
  let binary = ''
  // U dijelovima, jer previše argumenata odjednom ruši poziv.
  for (let i = 0; i < source.length; i += 0x8000) binary += String.fromCharCode(...source.subarray(i, i + 0x8000))
  return btoa(binary)
}

export const serializeBackup = ({ schemaVersion, exportedAt, data }: Backup) =>
  JSON.stringify({ app: APP, schemaVersion, exportedAt, data }, (_, value) => (value instanceof ArrayBuffer ? toBase64(value) : value))

export type ParsedBackup = { ok: true; backup: Backup } | { ok: false; reason: 'invalid' | 'newer' }

/** Provjerava cijelu datoteku prije ijedne promjene i vraća podatke u trenutačnoj shemi. */
export function parseBackup(json: string): ParsedBackup {
  const invalid = { ok: false, reason: 'invalid' } as const
  try {
    const raw: unknown = JSON.parse(json)
    // Novija kopija može imati i drukčiji oblik, pa se prepoznaje prije ostalih provjera.
    const head = z.looseObject({ app: z.literal(APP), schemaVersion: z.int() }).safeParse(raw)
    if (head.success && head.data.schemaVersion > BACKUP_VERSION) return { ok: false, reason: 'newer' }

    const { schemaVersion, exportedAt, data } = Envelope.parse(raw)
    const expected = VERSIONS.filter((v) => v.version <= schemaVersion).flatMap((v) => v.tables)
    const present = Object.keys(data)
    // Tablica koja nedostaje ili je nepoznata znači da kopija nije cjelovita.
    if (present.length !== expected.length || !expected.every((t) => present.includes(t))) return invalid

    return {
      ok: true,
      backup: { schemaVersion: BACKUP_VERSION, exportedAt, data: Tables.parse(upgradeData(data, schemaVersion)) },
    }
  } catch {
    return invalid
  }
}
