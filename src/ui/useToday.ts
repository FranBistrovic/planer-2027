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

export const useHour = () => useSyncExternalStore(subscribe, () => new Date().getHours())
