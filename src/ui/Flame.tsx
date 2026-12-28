import { useEffect, useRef, useState } from 'react'
import type { DateStr } from '../domain/dates'
import { isMilestone, type Streak } from '../domain/streak'

type Ignition = 'small' | 'big'

/** Zadnji dan za koji je vatrica već viđena upaljena, da se nakon "Poništi" ne pali ponovno. */
let burned: DateStr | undefined

/** Paljenje kad se današnji prvi cilj ispuni dok je vatrica na ekranu, a ne pri svakom otvaranju. */
function useIgnition({ today, lit, current }: Streak): Ignition | undefined {
  const [seen, setSeen] = useState({ today, lit })
  const [ignition, setIgnition] = useState<Ignition>()
  if (seen.today !== today || seen.lit !== lit) {
    setSeen({ today, lit })
    setIgnition(lit && seen.today === today && burned !== today ? (isMilestone(current) ? 'big' : 'small') : undefined)
  }
  useEffect(() => { if (lit) burned = today }, [today, lit])
  return ignition
}

const SPARKS = Array.from({ length: 8 }, (_, i) => i * 45)

/** Puna vatrica kad je današnji dan ispunjen, a inače samo obris. */
export function Flame({ streak, className = '' }: { streak: Streak; className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const ignition = useIgnition(streak)
  const [visible, setVisible] = useState(false)

  // Unosi su niže na ekranu, pa paljenje pričeka da se vatrica vidi.
  useEffect(() => {
    if (!ignition) return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      setVisible(true)
      observer.disconnect()
    })
    observer.observe(ref.current!)
    return () => {
      observer.disconnect()
      setVisible(false)
    }
  }, [ignition])

  return (
    <svg
      ref={ref}
      className={`flame ${className}`}
      data-lit={streak.lit ? '' : undefined}
      data-ignite={visible ? ignition : undefined}
      viewBox="0 0 24 27"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="flame" x2="0" y2="1">
          <stop stopColor="var(--flame-top)" />
          <stop offset="1" stopColor="var(--flame-bottom)" />
        </linearGradient>
        <radialGradient id="flame-glow">
          <stop stopColor="var(--flame-glow)" stopOpacity=".6" />
          <stop offset="1" stopColor="var(--flame-glow)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {streak.lit && <circle className="flame-glow" cx="12" cy="16" r="18" fill="url(#flame-glow)" />}
      {streak.lit && SPARKS.map((angle) => (
        <g key={angle} transform={`rotate(${angle} 12 15)`}><circle className="flame-spark" cx="12" cy="1" r="1.3" /></g>
      ))}
      <g className="flame-body">
        <path
          className="flame-shape"
          d="M12.6 1.5C13.4 6 19.8 9.4 19.8 16.6A7.8 8.4 0 0 1 4.2 16.6C4.2 13 6 10.9 7.4 8.8C8 10.4 8.7 11.2 9.7 11.6C9.2 7.8 10 4 12.6 1.5Z"
        />
        {streak.lit && <path fill="var(--flame-core)" d="M12.3 13.6C13 16 15.6 17 15.6 20A3.5 3.5 0 0 1 8.6 20C8.6 17.4 11.4 16.3 12.3 13.6Z" />}
      </g>
    </svg>
  )
}
