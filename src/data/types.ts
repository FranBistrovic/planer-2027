import type { DateStr } from '../domain/dates'

/** Vrijeme "HH:mm" prema satu. */
export type TimeStr = string
/** Trenutak u milisekundama (Date.now()). */
export type Timestamp = number
export type Shade = 1 | 2 | 3 | 4 | 5 | 6
export type Theme = 'sustav' | 'svijetla' | 'tamna'

/** Vraća točno ono što je promjena zamijenila, a ne i ono što je upisano poslije nje. */
export type Undo = () => Promise<void>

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

/** Obaveza nije među njima: ona nije događaj. */
export type StudyKind = 'lecture' | 'exercise' | 'exam'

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
  /** Samo u kategoriji Faks, i tamo neobavezno. Ispit se ne ponavlja. */
  studyKind?: StudyKind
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
  /** Samo kategorija čije stavke prikazuje ekran Faks. */
  isStudy?: boolean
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
  /** Čita se ili je na polici. Datum završetka o tome ne odlučuje. */
  status: 'reading' | 'read'
  totalPages?: number
  coverShade: Shade
  /** Samo uz `read`, i tada neobavezno. */
  finishedDate?: DateStr
  rating?: number
  impression?: string
  quotes: string[]
  createdAt: Timestamp
}

/** Koliko je stranica dodano, a ne do koje se stiglo. */
export interface BookPages extends Stamped {
  id: string
  bookId: string
  date: DateStr
  pages: number
  createdAt: Timestamp
}

export interface StoredImage {
  data: ArrayBuffer
  mime: string
}

export interface Cover extends StoredImage, Stamped {
  bookId: string
}

/** Dogovoren put. Svako je polje neobavezno; odlazak nije prije dolaska. */
export interface PaidTrip {
  /** Plaćena cijena, zasebno od cijene želje. */
  cents?: number
  arrival?: DateStr
  departure?: DateStr
}

export interface Wish extends Stamped {
  id: string
  /** Putovanja ili Stvari. */
  kind: 'travel' | 'thing'
  title: string
  note?: string
  /** Samo http i https. */
  url?: string
  priceCents?: number
  /** Nijansa pločice bez slike. */
  shade: Shade
  /** Postoji samo ako je želja ostvarena. */
  fulfilledDate?: DateStr
  /** Postoji samo ako je putovanje uplaćeno, i kad je bez podataka. Čita se kroz `paidTrip`. */
  paid?: PaidTrip
  createdAt: Timestamp
}

export interface WishImage extends StoredImage, Stamped {
  wishId: string
}

/** Bez broja kad ga serija nema ili nije upisan. */
export interface Season {
  id: string
  number?: number
  watchedDate?: DateStr
  rating?: number
}

/** Pogledan film ili serija. */
export interface Watched extends Stamped {
  id: string
  kind: 'film' | 'series'
  title: string
  /** Samo uz film; serija ih ima po sezonama. */
  watchedDate?: DateStr
  rating?: number
  /** Samo uz seriju, i tada barem jedna. */
  seasons?: Season[]
  place?: 'cinema' | 'home'
  /** Nikad zajedno s `companions`. */
  alone?: true
  companions?: string[]
  impression?: string
  /** Nijansa plakata bez slike. */
  shade: Shade
  createdAt: Timestamp
}

export interface Poster extends StoredImage, Stamped {
  watchedId: string
}

/** `mine`: obećala sam, `theirs`: obećano mi je, `both`: zajedno. */
export type DealKind = 'mine' | 'theirs' | 'both'

export interface Deal extends Stamped {
  id: string
  kind: DealKind
  title: string
  person?: string
  dueDate?: DateStr
  note?: string
  /** Dan kad je ispunjen; dok ga nema, dogovor vrijedi. */
  doneDate?: DateStr
  createdAt: Timestamp
}

export type MoneyKind = 'expense' | 'income'

export interface MoneyEntry extends Stamped {
  id: string
  /** Ista kao vrsta kategorije. */
  kind: MoneyKind
  /** Uvijek pozitivan; predznak određuje vrsta. */
  amountCents: number
  date: DateStr
  categoryId: string
  /** Bez polja je Račun; tako vrijede i svi unosi iz vremena kad je mjesto bilo jedno. */
  place?: Exclude<PlaceId, 'account'>
  note?: string
  createdAt: Timestamp
}

/** Račun, Novčanik i neobavezno Ostalo. */
export type PlaceId = 'account' | 'wallet' | 'other'

/** Postoji samo za mjesto čije je stanje upisano. */
export interface MoneyPlace extends Stamped {
  id: PlaceId
  /** Stanje bez ijednog zapisa, u centima. Današnje se računa, vidi `balancesOf`. */
  baseCents: number
}

/** Novac premješten s jednog mjesta na drugo; nije ni prihod ni trošak. */
export interface MoneyTransfer extends Stamped {
  id: string
  from: PlaceId
  to: PlaceId
  amountCents: number
  date: DateStr
  note?: string
  createdAt: Timestamp
}

export interface Debt extends Stamped {
  id: string
  /** `owe`: dugujem, `lent`: duguju mi. */
  direction: 'owe' | 'lent'
  person: string
  amountCents: number
  date: DateStr
  dueDate?: DateStr
  note?: string
  /** Mjesto na koje je novac stigao ili s kojeg je otišao. Bez polja stanje se ne mijenja. */
  place?: PlaceId
  createdAt: Timestamp
}

/** Povrat duga. Jedan zapis nosi i mjesto i kategoriju, pa isti iznos ne može dvaput promijeniti stanje. */
export interface Repayment extends Stamped {
  id: string
  debtId: string
  amountCents: number
  date: DateStr
  /** Bez polja stanje se ne mijenja. */
  place?: PlaceId
  /** Samo ako je povrat upisan i kao trošak, odnosno prihod. */
  categoryId?: string
  createdAt: Timestamp
}

/** Zasebne od kategorija obaveza i događaja. */
export interface MoneyCategory extends Stamped {
  id: string
  name: string
  kind: MoneyKind
  icon: string
  shade: Shade
  order: number
}

export interface Medication extends Stamped {
  id: string
  name: string
  note?: string
  createdAt: Timestamp
}

export type DayPart = 'morning' | 'noon' | 'afternoon' | 'evening'

export interface MedicationSlot {
  part: DayPart
  time?: TimeStr
}

/**
 * Raspored koji vrijedi od dana `from` do sljedećeg zapisa istog lijeka. Promjena
 * dodaje novi zapis, pa prošli dani ostaju kakvi su bili.
 */
export interface MedicationPlan extends Stamped {
  medicationId: string
  from: DateStr
  state: 'active' | 'paused' | 'archived'
  /** "Po potrebi" (`asNeeded`) nema doba dana, dane ni razdoblje. */
  kind: 'scheduled' | 'asNeeded'
  /** Slobodan tekst, npr. "1 tableta". */
  amount?: string
  slots: MedicationSlot[]
  /** 0 = ponedjeljak. Bez polja vrijedi svaki dan. */
  days?: number[]
  start: DateStr
  end?: DateStr
}

export interface MedicationIntake extends Stamped {
  id: string
  medicationId: string
  date: DateStr
  /** Nema ga kod uzimanja po potrebi. */
  part?: DayPart
  time?: TimeStr
  /** Količina kakva je bila pri uzimanju. */
  amount?: string
  createdAt: Timestamp
}

/** Ukupan broj koraka za dan. */
export interface Steps extends Stamped {
  date: DateStr
  count: number
}

/** 1 = loše, 5 = odlično. */
export type MoodScore = 1 | 2 | 3 | 4 | 5

export interface Mood extends Stamped {
  date: DateStr
  score: MoodScore
  text?: string
}

/** Dnevni ciljevi koji vrijede od dana `from` do sljedećeg zapisa. */
export interface Goals extends Stamped {
  from: DateStr
  sleepGoalMin: number
  waterGoalMl: number
  stepGoal: number
}

export interface Settings extends Stamped {
  id: 'settings'
  name?: string
  theme: Theme
  reduceTransparency: boolean
  firstUsedAt: Timestamp
  lastBackupAt?: Timestamp
  /** Stanje računa do sheme 8, kakvo je bilo pri prijelazu. Vrijedi `MoneyPlace`, a ovo samo prepoznaje promjenu sa starijeg uređaja. */
  accountBaseCents?: number
}

/** Stanje svih ostalih tablica prije zadnjeg uvoza. */
export interface ImportBackup extends Stamped {
  id: 'importBackup'
  createdAt: Timestamp
  schemaVersion: number
  data: Record<string, unknown[]>
}
