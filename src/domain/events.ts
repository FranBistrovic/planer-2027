import type { PlannerEvent } from '../data/types'
import { diffDays } from './dates'
import { minGap } from './recurrence'

export type EventFields = Omit<PlannerEvent, 'id' | 'excludedDates' | 'updatedAt'>

/** Poruka o neispravnom unosu ili `undefined`. */
export function eventError({ date, endDate, startTime, endTime, recurrence }: EventFields): string | undefined {
  if (endDate && endDate < date) return 'Završetak ne može biti prije početka.'
  const sameDay = !endDate || endDate === date
  if (sameDay && startTime && endTime && endTime <= startTime) {
    return 'Kraj mora biti nakon početka. Ako traje preko ponoći, upiši i datum završetka.'
  }
  if (recurrence && endDate && diffDays(date, endDate) >= minGap(recurrence.freq)) return 'Događaj mora završiti prije sljedećeg ponavljanja.'
  if (recurrence?.until && recurrence.until < date) return 'Ponavljanje ne može završiti prije početka.'
}

export const FREQUENCIES = [['daily', 'dnevno'], ['weekly', 'tjedno'], ['monthly', 'mjesečno'], ['yearly', 'godišnje']] as const
export const frequencyName = (event: Pick<PlannerEvent, 'recurrence'>) =>
  FREQUENCIES.find(([freq]) => freq === event.recurrence?.freq)?.[1]
