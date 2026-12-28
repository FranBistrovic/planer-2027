import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { DayData } from '../../data/day'
import { hasMedications } from '../../domain/medications'
import { GlassCard } from '../../ui/GlassCard'
import { usePhone } from '../../ui/usePhone'
import { balance } from './columns'
import { DayNote } from './DayNote'
import { MedicationCard } from './MedicationCard'
import { MoodCard } from './MoodCard'
import { SleepWindow } from './SleepWindow'
import { StepsCard } from './StepsCard'
import { TaskBoard } from './TaskBoard'
import { isEntering } from './useDayRoute'
import { WaterCard } from './WaterCard'
import { Workouts } from './Workouts'

const landscape = matchMedia('(orientation: landscape)')

const subscribeLandscape = (onChange: () => void) => {
  landscape.addEventListener('change', onChange)
  return () => landscape.removeEventListener('change', onChange)
}

/** Desno redom prelaze Bilješka, Treninzi i Koraci. */
const MOVABLE = 3

/**
 * Broj kartica koje su u položenom prikazu prešle u desni stupac. Mjeri se prije
 * iscrtavanja pri otvaranju dana, a nakon prvog dodira više se ne mijenja.
 */
function useMoved(day: DayData) {
  const box = useRef<HTMLDivElement>(null)
  const sideways = useSyncExternalStore(subscribeLandscape, () => landscape.matches)
  const isLandscape = !usePhone() && sideways
  // Uspravno je Bilješka zadnja, pa je i u dokumentu iza Sna i Tekućine.
  const [state, setState] = useState({ moved: isLandscape ? 0 : 1, done: true })
  const measured = useRef(false)
  const touched = useRef(false)

  // Prvi podaci mogu biti zapamćeni od prije, pa se do prvog dodira mjeri i s novima.
  useLayoutEffect(() => {
    if (!isLandscape || isEntering() || (measured.current && touched.current)) return
    setState({ moved: 0, done: false })
  }, [day, isLandscape])

  useLayoutEffect(() => {
    if (state.done) return
    const columns = box.current!
    columns.dataset.measure = ''
    const [left, right] = [...columns.children].map((column) => column.getBoundingClientRect().height)
    delete columns.dataset.measure
    measured.current = true
    setState(balance(state.moved, left, right, MOVABLE))
  }, [state])

  const touch = () => { touched.current = true }
  return { moved: state.moved, columns: { ref: box, onPointerDownCapture: touch, onKeyDownCapture: touch, onClickCapture: touch } }
}

/** Kartice Početne. Položeno u dva stupca iste visine, uspravno jedna ispod druge. */
export function DayColumns({ day, today }: { day: DayData; today: string }) {
  const { moved, columns } = useMoved(day)
  const { date, goals } = day

  const note = <DayNote date={date} saved={day.note} />
  const training = <GlassCard className="training-card px-4 pt-2 pb-3.5"><Workouts date={date} workouts={day.workouts} /></GlassCard>
  const steps = <StepsCard date={date} steps={day.steps} goal={goals.stepGoal} />

  return (
    <div className="home-columns" {...columns}>
      <div className="home-main">
        <TaskBoard {...day} />
        <MoodCard date={date} today={today} mood={day.mood} />
        {hasMedications(day.medications) && <MedicationCard date={date} today={today} {...day.medications} />}
        {moved < 3 && <div className="home-pair">{steps}{moved < 2 && training}</div>}
        {moved < 1 && note}
      </div>
      <div className="home-side">
        <div className="care-side">
          <SleepWindow date={date} saved={day.sleep} goal={goals.sleepGoalMin} />
          <div className="water-slot"><WaterCard date={date} drinks={day.drinks} goal={goals.waterGoalMl} /></div>
        </div>
        {moved > 2 && steps}
        {moved > 1 && training}
        {moved > 0 && note}
      </div>
    </div>
  )
}
