import type { Book, Category, Goals, MoneyCategory, MoneyKind, MoneyPlace, Settings, Shade, Timestamp } from './types'

const CATEGORIES: [name: string, icon: string, shade: Shade][] = [
  ['Faks', 'cap', 1],
  ['Posao', 'case', 3],
  ['Bookclub', 'book', 4],
  ['Zabava', 'ticket', 2],
  ['Trening', 'dumbbell', 5],
  ['Rođendan', 'cake', 6],
  ['Liječnik', 'cross', 3],
]

/** Naziv početne kategorije ekrana Faks. */
const STUDY = 'Faks'

export function defaultCategories(now: Timestamp): Category[] {
  return CATEGORIES.map(([name, icon, shade], order) => ({
    id: crypto.randomUUID(),
    name,
    icon,
    shade,
    order,
    isTraining: name === 'Trening',
    ...(name === STUDY && { isStudy: true }),
    updatedAt: now,
  }))
}

const MONEY_CATEGORIES: [kind: MoneyKind, name: string, icon: string, shade: Shade][] = [
  ['expense', 'Hrana', 'cart', 3],
  ['expense', 'Izlasci', 'fork', 5],
  ['expense', 'Stan i računi', 'home', 1],
  ['expense', 'Prijevoz', 'bus', 4],
  ['expense', 'Faks', 'cap', 2],
  ['expense', 'Odjeća', 'bag', 6],
  ['expense', 'Zdravlje', 'cross', 4],
  ['expense', 'Ostalo', 'dots', 5],
  ['income', 'Plaća', 'case', 2],
  ['income', 'Stipendija', 'cap', 4],
  ['income', 'Poklon', 'gift', 5],
  ['income', 'Ostalo', 'dots', 6],
]

export const defaultMoneyCategories = (now: Timestamp): MoneyCategory[] =>
  MONEY_CATEGORIES.map(([kind, name, icon, shade], order) => ({ id: crypto.randomUUID(), kind, name, icon, shade, order, updatedAt: now }))

export function defaultSettings(now: Timestamp): Settings {
  return {
    id: 'settings',
    theme: 'sustav',
    reduceTransparency: false,
    firstUsedAt: now,
    updatedAt: now,
  }
}

/** Raniji od svakog unosa, pa prvi ciljevi vrijede za sve dotadašnje dane. */
const ALWAYS = '0001-01-01'
export const DEFAULT_GOALS = { sleepGoalMin: 480, waterGoalMl: 2000, stepGoal: 10_000 }

export const defaultGoals = (now: Timestamp): Goals => ({ from: ALWAYS, ...DEFAULT_GOALS, updatedAt: now })

/** Postavke do sheme 2, kad su u njima bila i dva cilja. */
export type SettingsV2 = Settings & Pick<Goals, 'sleepGoalMin' | 'waterGoalMl'>

/** Prijelaz na shemu 3: ciljevi iz postavki postaju prvi zapis u `goals`. */
export function splitGoals({ sleepGoalMin, waterGoalMl, ...settings }: SettingsV2): { settings: Settings; goals: Goals } {
  return {
    settings,
    goals: { from: ALWAYS, sleepGoalMin, waterGoalMl, stepGoal: DEFAULT_GOALS.stepGoal, updatedAt: settings.updatedAt },
  }
}

/** Prijelaz na shemu 5: prema ranijem modelu sve su knjige bile na polici. */
export const shelved = (book: Omit<Book, 'status'>): Book => ({ ...book, status: 'read' })

/**
 * Prijelaz na shemu 4: kategorija koju treba spremiti s oznakom `isStudy`. To je ona
 * naziva Faks, od više njih prva po redu; ako je nema, nova na kraju popisa.
 */
export function studyCategory(categories: Category[], now: Timestamp): Category {
  const [found] = categories
    .filter((c) => c.name.trim().toLowerCase() === STUDY.toLowerCase())
    .sort((a, b) => a.order - b.order)
  if (found) return { ...found, isStudy: true }
  const order = Math.max(-1, ...categories.map((c) => c.order)) + 1
  return { ...defaultCategories(now).find((c) => c.isStudy)!, order }
}

/** Prijelaz na shemu 9: upisano stanje računa postaje stanje mjesta Račun, jednako u cent. Unosi bez mjesta već mu pripadaju. */
export const accountPlace = (settings: Settings | undefined): MoneyPlace[] =>
  settings?.accountBaseCents === undefined ? [] : [{ id: 'account', baseCents: settings.accountBaseCents, updatedAt: settings.updatedAt }]
