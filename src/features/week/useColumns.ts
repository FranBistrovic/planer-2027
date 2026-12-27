import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import type { Slot } from '../../domain/week'

const landscape = matchMedia('(orientation: landscape)')
const subscribe = (onChange: () => void) => {
  landscape.addEventListener('change', onChange)
  return () => landscape.removeEventListener('change', onChange)
}
export const useLandscape = () => useSyncExternalStore(subscribe, () => landscape.matches)

export interface Column {
  weight: number
  /** Iscrtana širina u pikselima. */
  width: number
}

/** Uža kartica od ove ima samo iPad mini u portretu. */
const COMPACT = 650

/** U portretu dan s preklapanjem dobiva širi stupac, da nazivi ostanu čitljivi. */
export function useColumns(slots: Slot[][]) {
  const ref = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(0)
  const wide = useLandscape()
  useLayoutEffect(() => {
    const element = ref.current!
    const measure = () => {
      const { paddingLeft, paddingRight } = getComputedStyle(element)
      setWidth(element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - parseFloat(getComputedStyle(element).getPropertyValue('--week-gutter')))
    }
    measure()
    // Odmah, prije iscrtavanja, da se pri okretanju ne vidi stari raspored.
    const observer = new ResizeObserver(() => flushSync(measure))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const compact = !wide && width < COMPACT - 38
  const weights = slots.map((day) => (!wide && day.some((s) => s.lanes > 1) ? (compact ? 1.3 : 1.4) : 1))
  const total = weights.reduce((a, b) => a + b, 0)
  return { ref, compact, columns: weights.map((weight): Column => ({ weight, width: (width * weight) / total })) }
}
