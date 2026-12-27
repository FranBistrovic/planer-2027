import { Navigate } from 'react-router'
import { hasMedications } from '../../domain/medications'
import { GlassCard } from '../../ui/GlassCard'
import { DayHero } from './DayHero'
import { DayNote } from './DayNote'
import { MedicationCard } from './MedicationCard'
import { MoodCard } from './MoodCard'
import { SleepWindow } from './SleepWindow'
import { StepsCard } from './StepsCard'
import { TaskBoard } from './TaskBoard'
import { useDayRoute } from './useDayRoute'
import { WaterCard } from './WaterCard'
import { WeekStrip } from './WeekStrip'
import { Workouts } from './Workouts'

export function DayScreen() {
  const { redirect, today, day, shown, nav } = useDayRoute('/dan')
  if (redirect) return <Navigate to={redirect} replace />

  return (
    <>
      <DayHero date={shown} today={today} name={day?.name} nav={nav} />
      <WeekStrip date={shown} today={today} />
      {day && (
        <div key={day.date} className="day-columns">
          <div className="flex min-w-0 flex-col gap-3.5 landscape:flex-1">
            <TaskBoard {...day} />
            <MoodCard date={day.date} today={today} mood={day.mood} />
            {hasMedications(day.medications) && <MedicationCard date={day.date} today={today} {...day.medications} />}
          </div>
          <div className="day-side">
            <SleepWindow date={day.date} saved={day.sleep} goal={day.goals.sleepGoalMin} />
            <WaterCard date={day.date} drinks={day.drinks} goal={day.goals.waterGoalMl} />
            <StepsCard date={day.date} steps={day.steps} goal={day.goals.stepGoal} />
            <GlassCard className="flex flex-col px-4 pt-2 pb-3.5 [grid-area:more] portrait:flex-row portrait:gap-7">
              <div className="portrait:min-w-0 portrait:flex-1"><Workouts date={day.date} workouts={day.workouts} /></div>
              <div className="flex flex-1 flex-col portrait:min-w-0"><DayNote date={day.date} saved={day.note} /></div>
            </GlassCard>
          </div>
        </div>
      )}
    </>
  )
}
