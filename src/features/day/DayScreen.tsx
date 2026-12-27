import { useEffect, useRef } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { useDay, type DayData } from '../../data/day'
import { addDays, formatDay, isDateStr } from '../../domain/dates'
import { hasMedications } from '../../domain/medications'
import { greeting } from '../../domain/greeting'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { useHour, useToday } from '../../ui/useToday'
import { DayNote } from './DayNote'
import { MedicationCard } from './MedicationCard'
import { SleepWindow } from './SleepWindow'
import { TaskBoard } from './TaskBoard'
import { WaterCard } from './WaterCard'
import { Workouts } from './Workouts'

const typing = () => {
  const active = document.activeElement
  return active instanceof HTMLElement && active.matches('main textarea, main [type=time]') ? active : null
}

/** Otvoren dijalog, nedovršen brzi unos ili pisanje u polju. */
const isEntering = () => !!document.querySelector('dialog[open], [data-unsaved]') || !!typing()

/** Ako je bio prikazan današnji dan, a prošla je ponoć, prelazi na novi, ali ne usred unosa. */
function useFollowToday(date: string | undefined, today: string) {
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
      if (date === previousToday.current) navigate(`/dan/${today}`, { replace: true })
      previousToday.current = today
    }
    const later = () => setTimeout(follow)
    const events = ['focusout', 'close', 'submit'] as const
    const stop = () => events.forEach((e) => document.removeEventListener(e, later, true))
    events.forEach((e) => document.addEventListener(e, later, true))
    follow()
    return stop
  }, [today, date, navigate])
}

export function DayScreen() {
  const { date } = useParams()
  const today = useToday()
  const hour = useHour()
  useFollowToday(date, today)

  // Dok se novi dan učitava, cijeli ekran ostaje na prethodnom, bez praznog međukoraka.
  const loaded = useDay(isDateStr(date) ? date : today, today)
  const last = useRef<DayData>(undefined)
  if (loaded) last.current = loaded
  const day = loaded ?? last.current

  if (!isDateStr(date)) return <Navigate to={`/dan/${today}`} replace />

  const shown = day?.date ?? date
  return (
    <>
      <ScreenHeader
        title={formatDay(shown)}
        subtitle={shown === today ? greeting(hour, day?.name) : `${shown.slice(0, 4)}.`}
        nav={{
          previous: { to: `/dan/${addDays(date, -1)}`, label: 'Prethodni dan' },
          next: { to: `/dan/${addDays(date, 1)}`, label: 'Sljedeći dan' },
          current: `/dan/${today}`,
        }}
      />
      {day && (
        <div key={day.date} className="day-grid flex-1" data-medications={hasMedications(day.medications) ? '' : undefined}>
          <TaskBoard {...day} />
          {hasMedications(day.medications) && <MedicationCard date={day.date} today={today} {...day.medications} />}
          <SleepWindow date={day.date} saved={day.sleep} goal={day.sleepGoalMin} />
          <WaterCard date={day.date} drinks={day.drinks} goal={day.waterGoalMl} />
          <GlassCard className="flex flex-col px-4 pt-2 pb-3.5 [grid-area:more]">
            <Workouts date={day.date} workouts={day.workouts} />
            <DayNote date={day.date} saved={day.note} />
          </GlassCard>
        </div>
      )}
    </>
  )
}
