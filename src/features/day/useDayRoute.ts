import { useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useDay } from '../../data/day'
import { useLatest } from '../../data/live'
import { addDays, isDateStr } from '../../domain/dates'
import { useToday } from '../../ui/useToday'

const typing = () => {
  const active = document.activeElement
  return active instanceof HTMLElement && active.matches('main textarea, main [type=time], main [data-writing]') ? active : null
}

/** Otvoren dijalog, nedovršen brzi unos ili pisanje u polju. */
export const isEntering = () => !!document.querySelector('dialog[open], [data-unsaved]') || !!typing()

/** Ako je bio prikazan današnji dan, a prošla je ponoć, prelazi na novi, ali ne usred unosa. */
function useFollowToday(path: string, date: string | undefined, today: string) {
  const navigate = useNavigate()
  const previousToday = useRef(today)

  // Fokus ostavljen preko noći ne smije zadržati jučerašnji dan.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') typing()?.blur() }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  useEffect(() => {
    if (previousToday.current === today) return
    const follow = () => {
      if (isEntering()) return
      stop()
      if (date === previousToday.current) navigate(`${path}/${today}`, { replace: true })
      previousToday.current = today
    }
    const later = () => setTimeout(follow)
    const events = ['focusout', 'close', 'submit'] as const
    const stop = () => events.forEach((e) => document.removeEventListener(e, later, true))
    events.forEach((e) => document.addEventListener(e, later, true))
    follow()
    return stop
  }, [today, date, navigate, path])
}

/** Dan iz adrese za ekrane koji prikazuju iste zapise jednog dana. `path` je npr. "/dan". */
export function useDayRoute(path: string) {
  const { date: param } = useParams()
  const today = useToday()
  useFollowToday(path, param, today)
  const valid = isDateStr(param)
  const date = valid ? param : today
  // Dok se novi dan učitava, cijeli ekran ostaje na prethodnom, bez praznog međukoraka.
  const day = useLatest(useDay(date, today))
  return {
    /** Kamo preusmjeriti ako adresa nema ispravan datum. */
    redirect: valid ? undefined : `${path}/${today}`,
    today,
    day,
    shown: day?.date ?? date,
    nav: {
      previous: { to: `${path}/${addDays(date, -1)}`, label: 'Prethodni dan' },
      next: { to: `${path}/${addDays(date, 1)}`, label: 'Sljedeći dan' },
      current: `${path}/${today}`,
    },
  }
}
