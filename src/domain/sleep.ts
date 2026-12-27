import type { TimeStr } from '../data/types'

const DAY = 24 * 60

export function toMinutes(time: TimeStr): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export const toTime = (minutes: number): TimeStr =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** Trajanje prema satu; odlazak na spavanje kasniji od buđenja bio je prethodnu večer. */
export const sleepMinutes = (bed: number, wake: number): number => (wake - bed + DAY) % DAY

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ')
}

export function goalText(minutes: number, goal: number): string {
  if (minutes === 0) return 'vremena moraju biti različita'
  if (minutes > 16 * 60) return 'provjeri vremena'
  if (minutes === goal) return 'točno prema cilju'
  return `${formatDuration(Math.abs(goal - minutes))} ${minutes < goal ? 'manje' : 'više'} od cilja`
}
