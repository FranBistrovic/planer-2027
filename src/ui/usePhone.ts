import { useSyncExternalStore } from 'react'

/** Uži od najužeg iPada (744 px) ili položen iPhone. Isti uvjet je u styles/phone.css. */
const phone = matchMedia('(max-width: 640px), (max-height: 500px) and (pointer: coarse)')
const subscribe = (onChange: () => void) => {
  phone.addEventListener('change', onChange)
  return () => phone.removeEventListener('change', onChange)
}
export const usePhone = () => useSyncExternalStore(subscribe, () => phone.matches)
