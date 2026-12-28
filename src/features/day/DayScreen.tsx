import { Navigate } from 'react-router'
import { DayColumns } from './DayColumns'
import { DayHero } from './DayHero'
import { useDayRoute } from './useDayRoute'
import { WeekStrip } from './WeekStrip'

export function DayScreen() {
  const { redirect, today, day, shown, nav } = useDayRoute('/dan')
  if (redirect) return <Navigate to={redirect} replace />

  return (
    <>
      <DayHero date={shown} today={today} name={day?.name} nav={nav} />
      <WeekStrip date={shown} today={today} />
      {day && <DayColumns key={day.date} day={day} today={today} />}
    </>
  )
}
