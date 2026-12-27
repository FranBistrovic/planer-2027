import { useEffect, useRef, useState } from 'react'
import type { Task } from '../data/types'

/** Koliko kvačica stoji na mjestu prije nego se obaveza premjesti. */
const SETTLE_MS = 600

/**
 * Upravo dodirnute obaveze zadržavaju mjesto dok se niz dodira ne smiri, pa se
 * popis ne pomiče ispod prsta kad ih se označava više zaredom.
 */
export function useHeldDone() {
  const [held, setHeld] = useState<ReadonlyMap<string, boolean>>(new Map())
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(settle.current), [])
  return {
    /** Vrijedi li obaveza za raspored još kao gotova odnosno nezavršena. */
    isDone: (t: Task) => held.get(t.id) ?? !!t.doneDate,
    hold: (t: Task) => {
      setHeld((current) => (current.has(t.id) ? current : new Map(current).set(t.id, !!t.doneDate)))
      clearTimeout(settle.current)
      settle.current = setTimeout(() => setHeld(new Map()), SETTLE_MS)
    },
  }
}
