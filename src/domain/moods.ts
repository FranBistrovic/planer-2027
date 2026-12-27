import type { Mood, MoodScore } from '../data/types'
import { addMonths, inMonth } from './dates'

/** Broj dana mjeseca "YYYY-MM" za svaku ocjenu. */
export function countMoods(moods: Mood[], month: string): Record<MoodScore, number> {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const m of moods) if (m.date.startsWith(`${month}-`)) counts[m.score]++
  return counts
}

const total = (counts: Record<MoodScore, number>) => Object.values(counts).reduce((a, b) => a + b, 0)

/** "Dana s unosom: 12 u siječnju, 25 u prosincu 2026." Godina stoji samo ako nije ista. */
export function describeMoods(moods: Mood[], month: string): string {
  const previous = addMonths(month, -1)
  const entered = total(countMoods(moods, month))
  if (!entered) return `${inMonth(month)} još nema unosa. Raspoloženje se upisuje na Početnoj i u Self careu.`
  const year = previous.slice(0, 4) === month.slice(0, 4) ? '.' : ` ${Number(previous.slice(0, 4))}.`
  return `Dana s unosom: ${entered} ${inMonth(month).toLowerCase()}, ${total(countMoods(moods, previous))} ${inMonth(previous).toLowerCase()}${year}`
}
