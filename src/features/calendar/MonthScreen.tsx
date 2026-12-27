import { Navigate, useParams } from 'react-router'
import { addMonths, formatMonth, isMonthStr } from '../../domain/dates'
import { EmptyState } from '../../ui/EmptyState'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { useToday } from '../../ui/useToday'

export function MonthScreen() {
  const { month } = useParams()
  const today = useToday()
  const current = `/mjesec/${today.slice(0, 7)}`
  if (!isMonthStr(month)) return <Navigate to={current} replace />

  return (
    <>
      <ScreenHeader
        title={formatMonth(month)}
        nav={{
          previous: { to: `/mjesec/${addMonths(month, -1)}`, label: 'Prethodni mjesec' },
          next: { to: `/mjesec/${addMonths(month, 1)}`, label: 'Sljedeći mjesec' },
          current,
        }}
      />
      <GlassCard className="flex flex-1">
        <EmptyState icon="month" title="Kalendar mjeseca" text="Uskoro: događaji, obaveze i blagdani." />
      </GlassCard>
    </>
  )
}
