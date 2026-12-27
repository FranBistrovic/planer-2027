import { Navigate, useParams } from 'react-router'
import { addDays, formatWeek, isDateStr, startOfWeek } from '../../domain/dates'
import { EmptyState } from '../../ui/EmptyState'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { useToday } from '../../ui/useToday'

export function WeekScreen() {
  const { monday } = useParams()
  const today = useToday()
  if (!isDateStr(monday)) return <Navigate to={`/tjedan/${startOfWeek(today)}`} replace />
  if (startOfWeek(monday) !== monday) return <Navigate to={`/tjedan/${startOfWeek(monday)}`} replace />

  const { range, years } = formatWeek(monday)
  return (
    <>
      <ScreenHeader
        title={range}
        subtitle={years}
        nav={{
          previous: { to: `/tjedan/${addDays(monday, -7)}`, label: 'Prethodni tjedan' },
          next: { to: `/tjedan/${addDays(monday, 7)}`, label: 'Sljedeći tjedan' },
          current: `/tjedan/${startOfWeek(today)}`,
        }}
      />
      <GlassCard className="flex flex-1">
        <EmptyState icon="week" title="Pregled tjedna" text="Uskoro: sedam dana na jednom mjestu, sa snom, tekućinom i treninzima." />
      </GlassCard>
    </>
  )
}
