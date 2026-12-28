import { useSyncExternalStore } from 'react'
import type { DateStr } from '../domain/dates'
import type { Sealed, Shown } from '../domain/skyHeart'

/** Pamti se samo na ovom uređaju, izvan baze, pa ne ulazi u sigurnosnu kopiju. */
const KEY = 'planer-2027:nebo'

export interface SkyMemory extends Shown {
  /** Prvo otvaranje verzije koja ovo ima. */
  first?: DateStr
  found?: boolean
  key?: string
  /** Isključeno srce uz mjesec. */
  heartOff?: boolean
}

function read(): SkyMemory {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

let memory = read()
const listeners = new Set<() => void>()

export function remember(change: SkyMemory) {
  memory = { ...memory, ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(memory))
  } catch {
    // Bez trajnog spremanja vrijedi do zatvaranja aplikacije.
  }
  listeners.forEach((notify) => notify())
}

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}
export const useSkyMemory = () => useSyncExternalStore(subscribe, () => memory)
export const skyMemory = () => memory

let sealed: Promise<Sealed> | undefined
/** Zapis je dio instalirane aplikacije, pa radi i bez mreže. */
export function loadSealed(): Promise<Sealed> {
  sealed ??= fetch(`${import.meta.env.BASE_URL}nebo.json`).then((response) => {
    if (!response.ok) throw new Error(`nebo.json: ${response.status}`)
    return response.json() as Promise<Sealed>
  })
  // Neuspjelo učitavanje ne pamti se, da sljedeći pokušaj može uspjeti.
  sealed.catch(() => { sealed = undefined })
  return sealed
}
