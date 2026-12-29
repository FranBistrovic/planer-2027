import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useLatest } from '../../data/live'
import { useStreak } from '../../data/orchard'
import { useSkyMemory } from '../../data/skyHeart'
import { formatDay, type DateStr } from '../../domain/dates'
import { greeting } from '../../domain/greeting'
import { isHintDue } from '../../domain/skyHeart'
import { streakLabel } from '../../domain/streak'
import { Flame } from '../../ui/Flame'
import { PeriodControls, type PeriodNav } from '../../ui/ScreenHeader'
import { useMinute } from '../../ui/useToday'
import { HeroSky } from './HeroSky'
import { SkyHeart, useFirstOpened } from './SkyHeart'
import { SkyHeartDialog } from './SkyHeartDialog'

/** Danas pozdrav pod lukom sunca i mjeseca, a za druge dane niža traka s datumom kao naslovom. */
export function DayHero({ date, today, name, nav }: { date: DateStr; today: DateStr; name?: string; nav: PeriodNav }) {
  const now = new Date(useMinute())
  const isToday = date === today
  const day = <time dateTime={date}>{formatDay(date)}</time>
  const title = greeting(now, name)
  const { first, found } = useSkyMemory()
  useFirstOpened(today)
  const [open, setOpen] = useState(false)

  return (
    <>
      <header className="hero" data-today={isToday ? '' : undefined}>
        <HeroSky now={now} orb={isToday} />
        {/* Prema duljini se smanjuju slova duljeg pozdrava. */}
        <div className="hero-text" style={{ '--length': title.length } as CSSProperties}>
          <h1>{isToday ? title : day}</h1>
          <p>{isToday ? day : `${date.slice(0, 4)}.`}</p>
          {isToday && !found && isHintDue(first, today, now.getHours()) && <p className="sky-hint">Mjesec ti danas nešto skriva...</p>}
        </div>
        <div className="hero-side">
          <PeriodControls nav={nav} />
          {isToday && <StreakBadge today={today} />}
        </div>
        {isToday && <SkyHeart now={now} today={today} open={open} onOpen={() => setOpen(true)} />}
      </header>
      {/* Izvan kartice, da ne naslijedi boje neba. */}
      {isToday && <SkyHeartDialog open={open} today={today} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Niz dana; vodi na Self care. */
function StreakBadge({ today }: { today: DateStr }) {
  const streak = useLatest(useStreak(today))
  // Dok se niz prvi put računa, mjesto je već zauzeto, da se gumbi ne pomaknu.
  if (!streak) return <div className="hero-streak" />
  return (
    <Link to={`/self-care/${today}`} className="hero-streak">
      <span><Flame streak={streak} className="h-[21px]" />{streakLabel(streak)}</span>
    </Link>
  )
}
