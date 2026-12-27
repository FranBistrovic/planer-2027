import { Link } from 'react-router'
import { TRIP_LOOK } from '../../domain/calendar'
import type { Trip } from '../../domain/wishes'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { Icon } from '../../ui/icons'
import { groupCard } from './CategoryGroup'

/** Uplaćeno putovanje koje obuhvaća dan; otvara želju iz koje se čita. */
export function TripCard({ trip }: { trip: Trip }) {
  return (
    <Link
      to={`/zelje/${trip.wishId}`}
      aria-label={`Putovanje: ${trip.title}, ${trip.dates}`}
      className={`${groupCard} flex min-h-[60px] items-center gap-2.5 px-3.5 py-2 active:bg-active`}
    >
      <CategoryIcon icon={TRIP_LOOK.icon} shade={TRIP_LOOK.shade} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[17px] font-semibold wrap-anywhere">{trip.title}</span>
        <span className="text-[14px] text-muted tabular-nums">{trip.dates}</span>
      </span>
      <Icon name="right" className="size-[18px] text-accent" />
    </Link>
  )
}
