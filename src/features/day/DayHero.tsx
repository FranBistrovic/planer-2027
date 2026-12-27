import { formatDay, type DateStr } from '../../domain/dates'
import { dayPhase, greeting, type DayPhase } from '../../domain/greeting'
import { arcPoint } from '../../domain/sky'
import { PeriodControls, type PeriodNav } from '../../ui/ScreenHeader'
import { useHour } from '../../ui/useToday'
import { MoonDisc, SkyTrack, SunDisc } from './skyArt'

/** Položaj na luku i vidljivost zvijezda prema dobu dana. */
const SKY: Record<DayPhase, { position: number; stars: number }> = {
  morning: { position: 413, stars: .45 },
  day: { position: 587, stars: 0 },
  evening: { position: 747, stars: 1 },
}
const STARS = [[60, 40, 1.3], [104, 74, 1], [142, 94, 1.3], [214, 88, 1], [238, 36, 1.5], [276, 68, 1.1], [92, 114, 1]]
const DISC = 42

/** Danas pozdrav s više neba, a za druge dane niža traka s datumom kao naslovom. */
export function DayHero({ date, today, name, nav }: { date: DateStr; today: DateStr; name?: string; nav: PeriodNav }) {
  const hour = useHour()
  const phase = dayPhase(hour)
  const { position, stars } = SKY[phase]
  const { x, y } = arcPoint(position)
  const isToday = date === today
  const Disc = phase === 'evening' ? MoonDisc : SunDisc
  const day = <time dateTime={date}>{formatDay(date)}</time>

  return (
    <header className="hero" data-phase={phase} data-today={isToday ? '' : undefined}>
      <svg className="absolute inset-0 -z-1 size-full" viewBox="0 0 700 104" preserveAspectRatio="none" fill="var(--sky-star)" aria-hidden="true">
        <path d="M0 92Q120 66 260 84T520 78T700 88V104H0Z" opacity=".09" />
        <path d="M0 100Q160 82 330 95T700 82V104H0Z" opacity=".12" />
      </svg>
      <svg className="hero-dome" viewBox="0 16 300 130" preserveAspectRatio="xMidYMin meet" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id="hero-glow">
            <stop stopColor="var(--sky-star)" stopOpacity=".55" />
            <stop offset="1" stopColor="var(--sky-star)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g fill="var(--sky-star)" opacity={stars}>
          {STARS.map(([cx, cy, r]) => <circle key={cx} cx={cx} cy={cy} r={r} />)}
        </g>
        <SkyTrack />
        <circle cx={x} cy={y} r={phase === 'evening' ? 34 : 58} fill="url(#hero-glow)" />
        <Disc x={x - DISC / 2} y={y - DISC / 2} width={DISC} height={DISC} />
      </svg>
      <div className="hero-text">
        <h1>{isToday ? greeting(hour, name) : day}</h1>
        <p>{isToday ? day : `${date.slice(0, 4)}.`}</p>
      </div>
      <PeriodControls nav={nav} />
    </header>
  )
}
