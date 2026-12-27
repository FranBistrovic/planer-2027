import { useSyncExternalStore } from 'react'
import { timeNow, today } from '../domain/dates'

/** iPad drži aplikaciju otvorenom danima, pa se datum provjerava i pri povratku u nju. */
function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 30_000)
  document.addEventListener('visibilitychange', onChange)
  window.addEventListener('pageshow', onChange)
  window.addEventListener('focus', onChange)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onChange)
    window.removeEventListener('pageshow', onChange)
    window.removeEventListener('focus', onChange)
  }
}

export const useToday = () => useSyncExternalStore(subscribe, today)

/** Sadašnje vrijeme "HH:mm". */
export const useTime = () => useSyncExternalStore(subscribe, timeNow)

/** Početak sadašnje minute, kao trenutak. */
export const useMinute = () => useSyncExternalStore(subscribe, () => Math.floor(Date.now() / 60_000) * 60_000)
