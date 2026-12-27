import { EmptyState } from '../../ui/EmptyState'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'

export function SettingsScreen() {
  return (
    <>
      <ScreenHeader title="Postavke" />
      <GlassCard className="flex flex-1">
        <EmptyState icon="settings" title="Postavke stižu uskoro" text="Tema zasad prati izgled uređaja, svijetli ili tamni." />
      </GlassCard>
    </>
  )
}
