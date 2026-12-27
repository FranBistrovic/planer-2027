import { EmptyState } from '../../ui/EmptyState'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'

export function LibraryScreen() {
  return (
    <>
      <ScreenHeader title="Knjižnica" />
      <GlassCard className="flex flex-1">
        <EmptyState icon="library" title="Police su još prazne" text="Uskoro: pročitane knjige s koricama, ocjenama i citatima." />
      </GlassCard>
    </>
  )
}
