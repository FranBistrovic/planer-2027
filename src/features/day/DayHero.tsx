import type { CSSProperties } from 'react'
import { formatDay, type DateStr } from '../../domain/dates'
import { greeting } from '../../domain/greeting'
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
      <PeriodControls nav={nav} />
    </header>
  )
}
