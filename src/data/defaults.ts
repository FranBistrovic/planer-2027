import type { Category, Goals, Settings, Shade, Timestamp } from './types'

const CATEGORIES: [name: string, icon: string, shade: Shade][] = [
  ['Faks', 'cap', 1],
  ['Posao', 'case', 3],
  ['Bookclub', 'book', 4],
  ['Zabava', 'ticket', 2],
  ['Trening', 'dumbbell', 5],
  ['Rođendan', 'cake', 6],
  ['Liječnik', 'cross', 3],
]

export function defaultCategories(now: Timestamp): Category[] {
  return CATEGORIES.map(([name, icon, shade], order) => ({
    id: crypto.randomUUID(),
    name,
    icon,
    shade,
    order,
    isTraining: name === 'Trening',
    updatedAt: now,
  }))
}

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
