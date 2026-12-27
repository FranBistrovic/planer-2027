import type { ComponentProps } from 'react'

/** Zamućeni sloj. Na jednom ekranu smiju biti najviše četiri, zajedno s navigacijom. */
export function GlassCard({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={`glass ${className}`} {...props} />
}
