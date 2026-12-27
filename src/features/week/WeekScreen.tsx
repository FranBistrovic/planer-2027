import { Navigate, useLocation, useParams } from 'react-router'
import { useAgenda } from '../../data/events'
import { monthOfWeek } from '../../domain/calendar'
import { addDays, formatWeek, isDateStr, startOfWeek } from '../../domain/dates'
import { EmptyState } from '../../ui/EmptyState'
import { GlassCard } from '../../ui/GlassCard'
import { useToday } from '../../ui/useToday'
import { CalendarHeader } from '../calendar/CalendarHeader'

export function WeekScreen() {
  const { monday } = useParams()
  const today = useToday()
  const agenda = useAgenda()
  const { state } = useLocation() as { state: { month?: string } | null }
  if (!isDateStr(monday)) return <Navigate to={`/tjedan/${startOfWeek(today)}`} replace />
  if (startOfWeek(monday) !== monday) return <Navigate to={`/tjedan/${startOfWeek(monday)}`} replace />

  const { range, years } = formatWeek(monday)
  return (
    <>
      <CalendarHeader
        title={range}
        subtitle={years}
        view="week"
        nav={{
          previous: { to: `/tjedan/${addDays(monday, -7)}`, label: 'Prethodni tjedan' },
          next: { to: `/tjedan/${addDays(monday, 7)}`, label: 'Sljedeći tjedan' },
          current: `/tjedan/${startOfWeek(today)}`,
        }}
        week={monday}
        month={monthOfWeek(monday, today, state?.month)}
        newDate={startOfWeek(today) === monday ? today : monday}
        today={today}
        categories={agenda?.categories}
      />
      <GlassCard className="flex flex-1">
        <EmptyState icon="week" title="Pregled tjedna" text="Uskoro: sedam dana na jednom mjestu, sa snom, tekućinom i treninzima." />
      </GlassCard>
    </>
  )
}
