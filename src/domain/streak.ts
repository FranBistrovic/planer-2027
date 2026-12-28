import { addDays, type DateStr } from './dates'
import { countOf } from './numbers'
import type { Stage } from './orchard'

export interface Streak {
  /** Dan za koji niz vrijedi. */
  today: DateStr
  /** Uzastopni dani do danas, ili do jučer dok današnji cilj još nije ispunjen. */
  current: number
  longest: number
  /** Je li danas ispunjen barem jedan cilj. */
  lit: boolean
}

/** `grown` je iz `growOrchard`: samo dani s barem jednim ispunjenim ciljem. Budući se ne broje. */
export function streakOf(grown: Record<DateStr, Stage>, today: DateStr): Streak {
  let last: DateStr | undefined
  let run = 0
  let longest = 0
  for (const date of Object.keys(grown).filter((d) => d <= today).sort()) {
    run = last && addDays(last, 1) === date ? run + 1 : 1
    longest = Math.max(longest, run)
    last = date
  }
  const lit = last === today
  return { today, current: lit || last === addDays(today, -1) ? run : 0, longest, lit }
}

export const countDays = (n: number) => countOf(n, 'dan', 'dana', 'dana')

export const streakLabel = ({ current }: Streak) => (current ? `${countDays(current)} zaredom` : 'Danas počinje novi niz')

/** Dani za koje je paljenje vatrice svečanije. */
export const isMilestone = (days: number) => [7, 30, 100, 365].includes(days)
