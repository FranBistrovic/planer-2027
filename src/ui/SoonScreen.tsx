import { EmptyState } from './EmptyState'
import { GlassCard } from './GlassCard'
import type { IconName } from './icons'
import { ScreenHeader } from './ScreenHeader'

/** Ekran čija faza još nije gotova. */
export function SoonScreen({ title, icon, text }: { title: string; icon: IconName; text: string }) {
  return (
    <>
      <ScreenHeader title={title} />
      <GlassCard className="flex flex-1">
        <EmptyState icon={icon} title="Stiže uskoro" text={text} />
      </GlassCard>
    </>
  )
}
