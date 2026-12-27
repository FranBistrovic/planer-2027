import type { Drink, Goals, Sleep, Steps } from '../data/types'
import { DEFAULT_GOALS } from '../data/defaults'
import type { DateStr } from './dates'
import { sleepMinutes, toMinutes } from './sleep'

/** Broj ispunjenih ciljeva: prazno mjesto, klica, mladica, stablo. */
export type Stage = 0 | 1 | 2 | 3
export type GoalValues = Omit<Goals, 'from' | 'updatedAt'>

/** Dulji san vjerojatno je krivo upisan, pa se ne broji. */
const LONGEST_SLEEP = 16 * 60

/** Ciljevi koji su vrijedili na zadani dan. */
export function goalsOn(goals: Goals[], date: DateStr): GoalValues {
  return goals.reduce<Goals | undefined>(
    (last, g) => (g.from <= date && (!last || g.from > last.from) ? g : last),
    undefined,
  ) ?? DEFAULT_GOALS
}

export interface DayEntries {
  sleep?: Pick<Sleep, 'bedTime' | 'wakeTime'>
  drinks: Pick<Drink, 'ml'>[]
  steps?: Pick<Steps, 'count'>
}

export function goalProgress({ sleep, drinks, steps }: DayEntries, goals: GoalValues) {
  const minutes = sleep ? sleepMinutes(toMinutes(sleep.bedTime), toMinutes(sleep.wakeTime)) : 0
  const ml = drinks.reduce((sum, d) => sum + d.ml, 0)
  const count = steps?.count ?? 0
  return {
    sleep: { value: minutes, met: !!sleep && minutes >= goals.sleepGoalMin && minutes <= LONGEST_SLEEP },
    water: { value: ml, met: drinks.length > 0 && ml >= goals.waterGoalMl },
    steps: { value: count, met: !!steps && count >= goals.stepGoal },
  }
}

export const stageOf = (entries: DayEntries, goals: GoalValues): Stage =>
  Object.values(goalProgress(entries, goals)).filter((g) => g.met).length as Stage

/** Što je naraslo po danima. Dani bez ispunjenog cilja nisu u popisu. */
export function growOrchard(records: { sleep: Sleep[]; drinks: Drink[]; steps: Steps[]; goals: Goals[] }): Record<DateStr, Stage> {
  const days = new Map<DateStr, DayEntries>()
  const on = (date: DateStr) => {
    const day = days.get(date) ?? { drinks: [] }
    days.set(date, day)
    return day
  }
  for (const s of records.sleep) on(s.date).sleep = s
  for (const d of records.drinks) on(d.date).drinks.push(d)
  for (const s of records.steps) on(s.date).steps = s

  const grown: Record<DateStr, Stage> = {}
  for (const [date, entries] of days) {
    const stage = stageOf(entries, goalsOn(records.goals, date))
    if (stage) grown[date] = stage
  }
  return grown
}

export const STAGE_NAMES = ['prazno mjesto', 'klica', 'mladica', 'stablo'] as const
const FORMS = [
  [3, 'stablo', 'stabla', 'stabala'],
  [2, 'mladica', 'mladice', 'mladica'],
  [1, 'klica', 'klice', 'klica'],
] as const

function counted(n: number, [, one, few, many]: (typeof FORMS)[number]) {
  const [last, teens] = [n % 10, n % 100]
  if (last === 1 && teens !== 11) return `${n} ${one}`
  return `${n} ${last >= 2 && last <= 4 && (teens < 12 || teens > 14) ? few : many}`
}

export const countTrees = (n: number) => counted(n, FORMS[0])

/** "3 stabla, 5 mladica, 1 klica"; prazan tekst ako ništa nije naraslo. */
export function describeOrchard(stages: Stage[]): string {
  return FORMS.map((form) => [stages.filter((s) => s === form[0]).length, form] as const)
    .filter(([n]) => n)
    .map(([n, form]) => counted(n, form))
    .join(', ')
}
