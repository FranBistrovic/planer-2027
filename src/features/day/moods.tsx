import type { ReactNode } from 'react'
import type { MoodScore, Shade } from '../../data/types'

/** Razlikuju se izrazom i nazivom, a ne samo nijansom. */
export const MOODS: { score: MoodScore; name: string; shade: Shade; lines: string; shapes: ReactNode }[] = [
  { score: 1, name: 'Loše', shade: 6, lines: 'M10.8 14.6l4.2-2M25.2 14.6l-4.2-2M12 26.5Q18 20.5 24 26.5', shapes: <><circle cx="13.5" cy="18" r="1.3" /><circle cx="22.5" cy="18" r="1.3" /></> },
  { score: 2, name: 'Slabo', shade: 5, lines: 'M13 25.3Q18 22.3 23 25.3', shapes: <><circle cx="13" cy="16" r="1.5" /><circle cx="23" cy="16" r="1.5" /></> },
  { score: 3, name: 'Onako', shade: 4, lines: 'M13 24H23', shapes: <><circle cx="13" cy="16" r="1.5" /><circle cx="23" cy="16" r="1.5" /></> },
  { score: 4, name: 'Dobro', shade: 3, lines: 'M12 21.5Q18 27.5 24 21.5', shapes: <><circle cx="13" cy="15.5" r="1.5" /><circle cx="23" cy="15.5" r="1.5" /></> },
  { score: 5, name: 'Odlično', shade: 2, lines: 'M10.5 16.5Q13 12.7 15.5 16.5M20.5 16.5Q23 12.7 25.5 16.5', shapes: <path d="M11 20.5H25Q24.3 28 18 28T11 20.5Z" /> },
]

/** Smajlić u krugu nijanse svoje ocjene. */
export function MoodFace({ score, className }: { score: MoodScore; className: string }) {
  const { shade, lines, shapes } = MOODS[score - 1]
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="17.5" fill={`var(--n${shade})`} />
      <path d={lines} fill="none" stroke={`var(--g${shade})`} strokeWidth="1.9" strokeLinecap="round" />
      <g fill={`var(--g${shade})`}>{shapes}</g>
    </svg>
  )
}
