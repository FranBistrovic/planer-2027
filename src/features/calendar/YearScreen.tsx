import { Navigate, useParams } from 'react-router'
import { isYearStr } from '../../domain/dates'
import { EmptyState } from '../../ui/EmptyState'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { useToday } from '../../ui/useToday'

export function YearScreen() {
  const { year } = useParams()
  const today = useToday()
  const current = `/godina/${today.slice(0, 4)}`
  if (!isYearStr(year)) return <Navigate to={current} replace />

  const shift = (n: number) => `/godina/${String(Number(year) + n).padStart(4, '0')}`
  return (
    <>
      <ScreenHeader
        title={`${Number(year)}.`}
        nav={{
          previous: { to: shift(-1), label: 'Prethodna godina' },
          next: { to: shift(1), label: 'Sljedeća godina' },
          current,
        }}
      />
      <GlassCard className="flex flex-1">
        <EmptyState icon="year" title="Pregled godine" text="Uskoro: svih dvanaest mjeseci na jednom ekranu." />
      </GlassCard>
    </>
  )
}
