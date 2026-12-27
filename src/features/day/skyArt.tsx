import type { SVGProps } from 'react'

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
