import { Navigate, useSearchParams } from 'react-router'
import { useLatest } from '../../data/live'
import { useOrchard, useStreak } from '../../data/orchard'
import { formatDay, isMonthStr, isYearStr } from '../../domain/dates'
import { hasMedications } from '../../domain/medications'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { MedicationCard } from '../day/MedicationCard'
import { MoodCard } from '../day/MoodCard'
import { SleepWindow } from '../day/SleepWindow'
import { StepsCard } from '../day/StepsCard'
import { useDayRoute } from '../day/useDayRoute'
import { WaterCard } from '../day/WaterCard'
import { Workouts } from '../day/Workouts'
import { OrchardCard } from './OrchardCard'

/** Voćnjak, pa isti zapisi i iste kartice kao na Početnoj, bez obaveza. */
export function SelfCareScreen() {
  const { redirect, today, day, shown, nav } = useDayRoute('/self-care')
  // Listanje voćnjaka ostaje u adresi, pa ga povratak s biljke zatekne na istom mjestu.
  const [search, setSearch] = useSearchParams()
  const chosen = search.get('vocnjak') ?? undefined
  const orchard = useLatest(useOrchard(isMonthStr(chosen) || isYearStr(chosen) ? chosen : shown.slice(0, 7)))
  const streak = useLatest(useStreak(today))
  if (redirect) return <Navigate to={redirect} replace />

  return (
    <>
      <ScreenHeader title="Self care" subtitle={formatDay(shown) + (shown === today ? ', danas' : '')} nav={nav} />
      {day && orchard && streak && (
        <OrchardCard day={day} today={today} streak={streak} {...orchard} onPeriod={(vocnjak) => setSearch({ vocnjak }, { replace: true })} />
      )}
      {day && orchard && streak && (
        <div key={day.date} className="day-columns">
          <div className="flex min-w-0 flex-col gap-3.5 landscape:flex-1">
            <MoodCard date={day.date} today={today} mood={day.mood} overview />
            <MedicationCard date={day.date} today={today} {...day.medications} manage={{ any: day.anyMedication }} />
            {/* Uz visoku karticu lijekova stoje jedno do drugog, da lijevi stupac ne postane predug. */}
            <div className="care-pair" data-stacked={hasMedications(day.medications) ? undefined : ''}>
              <StepsCard date={day.date} steps={day.steps} goal={day.goals.stepGoal} />
              <GlassCard className="px-4 pt-2 pb-3.5">
                <Workouts date={day.date} workouts={day.workouts} />
              </GlassCard>
            </div>
          </div>
          <div className="care-side">
            <SleepWindow date={day.date} saved={day.sleep} goal={day.goals.sleepGoalMin} />
            <div className="water-slot"><WaterCard date={day.date} drinks={day.drinks} goal={day.goals.waterGoalMl} /></div>
          </div>
        </div>
      )}
    </>
  )
}
