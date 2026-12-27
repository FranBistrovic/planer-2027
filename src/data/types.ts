import type { DateStr } from '../domain/dates'

/** Vrijeme "HH:mm" prema satu. */
export type TimeStr = string
/** Trenutak u milisekundama (Date.now()). */
export type Timestamp = number
export type Shade = 1 | 2 | 3 | 4 | 5 | 6
export type Theme = 'sustav' | 'svijetla' | 'tamna'

/** `updatedAt` imaju svi zapisi, radi kasnije sinkronizacije. */
interface Stamped {
  updatedAt: Timestamp
}

/** `date` je dan buđenja. */
export interface Sleep extends Stamped {
  date: DateStr
  bedTime: TimeStr
  wakeTime: TimeStr
}

export interface Drink extends Stamped {
  id: string
  date: DateStr
  ml: number
  createdAt: Timestamp
}

export interface Workout extends Stamped {
  id: string
  date: DateStr
  type: string
  durationMin: number
  intensity: 1 | 2 | 3
  note?: string
  /** Planirani događaj iz kojeg je zapis nastao. */
  eventId?: string
  occurrenceDate?: DateStr
  createdAt: Timestamp
}

export interface DayNote extends Stamped {
  date: DateStr
  text: string
}

export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  until?: DateStr
}

/** Bez `startTime` događaj traje cijeli dan. */
export interface PlannerEvent extends Stamped {
  id: string
  title: string
  date: DateStr
  endDate?: DateStr
  startTime?: TimeStr
  endTime?: TimeStr
  categoryId: string
  note?: string
  recurrence?: Recurrence
  excludedDates: DateStr[]
}

export interface Category extends Stamped {
  id: string
  name: string
  shade: Shade
  /** Ključ iz ugrađenog skupa ikona. */
  icon: string
  order: number
  isTraining: boolean
}

/** `doneDate` postoji samo ako je obaveza gotova. */
export interface Task extends Stamped {
  id: string
  title: string
  categoryId: string
  date?: DateStr
  /** Samo uz `date`. */
  time?: TimeStr
  note?: string
  doneDate?: DateStr
  createdAt: Timestamp
}

export interface Book extends Stamped {
  id: string
  title: string
  author?: string
  coverShade: Shade
  finishedDate?: DateStr
  rating?: number
  impression?: string
  quotes: string[]
  createdAt: Timestamp
}

export interface Cover extends Stamped {
  bookId: string
  data: ArrayBuffer
  mime: string
}

export interface Settings extends Stamped {
  id: 'settings'
  name?: string
  sleepGoalMin: number
  waterGoalMl: number
  theme: Theme
  reduceTransparency: boolean
  firstUsedAt: Timestamp
  lastBackupAt?: Timestamp
}

/** Stanje svih ostalih tablica prije zadnjeg uvoza. */
export interface ImportBackup extends Stamped {
  id: 'importBackup'
  createdAt: Timestamp
  schemaVersion: number
  data: Record<string, unknown[]>
}
