import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useLatest } from '../../data/live'
import { useStreak } from '../../data/orchard'
import { formatDay, type DateStr } from '../../domain/dates'
import { greeting } from '../../domain/greeting'
import { streakLabel } from '../../domain/streak'
import { Flame } from '../../ui/Flame'
import { PeriodControls, type PeriodNav } from '../../ui/ScreenHeader'
import { useMinute } from '../../ui/useToday'
import { HeroSky } from './HeroSky'

/** Danas pozdrav pod lukom sunca i mjeseca, a za druge dane niža traka s datumom kao naslovom. */
export function DayHero({ date, today, name, nav }: { date: DateStr; today: DateStr; name?: string; nav: PeriodNav }) {
  const now = new Date(useMinute())
  const isToday = date === today
  const day = <time dateTime={date}>{formatDay(date)}</time>
  const title = greeting(now, name)

  return (
    <header className="hero" data-today={isToday ? '' : undefined}>
      <HeroSky now={now} orb={isToday} />
      {/* Prema duljini se smanjuju slova duljeg pozdrava. */}
      <div className="hero-text" style={{ '--length': title.length } as CSSProperties}>
        <h1>{isToday ? title : day}</h1>
        <p>{isToday ? day : `${date.slice(0, 4)}.`}</p>
      </div>
      <div className="hero-side">
        <PeriodControls nav={nav} />
        {isToday && <StreakBadge today={today} />}
      </div>
    </header>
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
