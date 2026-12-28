import type { SVGProps } from 'react'

/** Srce u mreži 24x24 i zvjezdica u mreži 10x10. */
export const HEART = 'M12 19.5C5 15 3.5 11.5 4 8.8c.8-4 6-4.5 8-.8 2-3.7 7.2-3.2 8 .8.5 2.7-1 6.2-8 10.7z'
export const SPARK = 'M5 0Q5.6 4.4 10 5 5.6 5.6 5 10 4.4 5.6 0 5 4.4 4.4 5 0Z'

/** Srp mjeseca u mreži 36x36, isti u prozoru sa snom i u pozdravu. */
export const CRESCENT = 'M24.5 21.4A8.6 8.6 0 1 1 15.3 9.5 7 7 0 0 0 24.5 21.4Z'

/** Mjesec, sunce i luk prozora sa snom. Luk je u mreži iz `domain/sky`. */
export const MoonDisc = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 36 36" aria-hidden="true" {...props}>
    <circle cx="18" cy="18" r="17" fill="var(--moon-disc)" stroke="var(--moon-ring)" />
    <path d={CRESCENT} fill="var(--moon)" />
  </svg>
)

export const SunDisc = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 36 36" aria-hidden="true" {...props}>
    <circle cx="18" cy="18" r="17" fill="var(--sun-halo)" />
    <circle cx="18" cy="18" r="10.5" fill="var(--sun)" />
  </svg>
)

export const SkyTrack = () => (
  <>
    <path d="M34 150A116 116 0 0 1 266 150" stroke="var(--sky-track)" strokeWidth="2" strokeLinecap="round" />
    <path pathLength="20" d="M43 150A107 107 0 0 1 257 150" stroke="var(--sky-tick)" strokeWidth="4" strokeDasharray=".05 .95" />
  </>
)
