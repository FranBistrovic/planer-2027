import { useRef } from 'react'
import type { DayData } from '../../data/day'
import { addMonths, datesOfMonth, formatMonth, inMonth, type DateStr } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { countTrees, describeOrchard, goalProgress, type Stage } from '../../domain/orchard'
import { formatDuration } from '../../domain/sleep'
import { countDays, streakLabel, type Streak } from '../../domain/streak'
import { Button } from '../../ui/Button'
import { Flame } from '../../ui/Flame'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { Meadow, MeadowDefs, SmallMeadow, type Grown } from './Meadow'

interface Props {
  day: DayData
  today: DateStr
  streak: Streak
  /** "YYYY-MM" ili "YYYY". */
  period: string
  grown: Grown
  onPeriod: (period: string) => void
}

/** Livada za mjesec ili 12 livada za godinu, a ispod njih ciljevi prikazanog dana. */
export function OrchardCard({ day, today, streak, period, grown, onPeriod }: Props) {
  const monthButton = useRef<HTMLButtonElement>(null)
  const isMonth = period.length === 7
  const year = period.slice(0, 4)
  // Unos za budući dan ne crta se prije tog dana.
  const visible: Grown = Object.fromEntries(Object.entries(grown).filter(([date]) => date <= today))
  const stages = Object.values(visible)
  const shift = (by: number) =>
    onPeriod(isMonth ? addMonths(period, by) : addMonths(`${year}-01`, 12 * by).slice(0, 4))

  function showMonth(month: string) {
    onPeriod(month)
    monthButton.current!.focus({ preventScroll: true })
  }

  return (
    <GlassCard aria-labelledby="vocnjak" className="px-3.5 pt-3 pb-3.5">
      <MeadowDefs />
      <div className="phone-stack mb-2.5 flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-3 pl-1">
          <Flame streak={streak} className="h-9" />
          <div>
            <h2 id="vocnjak" className="text-[23px]">Voćnjak{isMonth ? `, ${formatMonth(period).toLowerCase()}` : ` ${year}.`}</h2>
            <p className="text-[14px] text-muted tabular-nums">
              {/* Ako nema mjesta, najduži niz prelazi u drugi red. */}
              <span className="font-[550] whitespace-nowrap text-ink">{streakLabel(streak)}</span>
              {streak.longest > 0 && <>, <span className="whitespace-nowrap">najduži niz {countDays(streak.longest)}</span></>}
            </p>
          </div>
        </div>
        <div className="flex flex-none items-center gap-1.5">
          <div role="group" aria-label="Prikaz voćnjaka" className="flex gap-[3px] rounded-[15px] bg-active p-[3px]">
            <button
              ref={monthButton}
              type="button"
              aria-pressed={isMonth}
              className={toggle(isMonth)}
              onClick={() => { if (!isMonth) onPeriod(today.startsWith(year) ? today.slice(0, 7) : `${year}-01`) }}
            >
              Mjesec
            </button>
            <button type="button" aria-pressed={!isMonth} className={toggle(!isMonth)} onClick={() => onPeriod(year)}>Godina</button>
          </div>
          <Button aria-label={isMonth ? 'Prethodni mjesec' : 'Prethodna godina'} onClick={() => shift(-1)}><Icon name="left" /></Button>
          <Button aria-label={isMonth ? 'Sljedeći mjesec' : 'Sljedeća godina'} onClick={() => shift(1)}><Icon name="right" /></Button>
        </div>
      </div>
      {isMonth
        ? <Meadow month={period} days={datesOfMonth(period)} grown={visible} today={today} />
        : <Year year={year} grown={visible} today={today} onMonth={showMonth} />}
      <div className="orchard-goals">
        <Goals day={day} />
        <Total title={isMonth ? inMonth(period) : `U ${year}. godini`} stages={stages} />
      </div>
    </GlassCard>
  )
}

const toggle = (on: boolean) => `min-h-11 rounded-[12px] px-[13px] text-[15px] font-[550] ${on ? 'bg-accent text-on-accent' : ''}`
const tile = 'min-w-0 rounded-nav bg-fill px-[11px] pt-[9px] pb-[11px] tabular-nums shadow-hairline'

function Year({ year, grown, today, onMonth }: { year: string; grown: Grown; today: DateStr; onMonth: (month: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2 landscape:grid-cols-4">
      {Array.from({ length: 12 }, (_, i) => {
        const month = addMonths(`${year}-01`, i)
        const days = datesOfMonth(month)
        const name = formatMonth(month).split(' ')[0]
        const trees = month <= today.slice(0, 7) && countTrees(days.filter((d) => grown[d] === 3).length)
        return (
          <button
            key={month}
            type="button"
            aria-label={trees ? `${name}, ${trees}` : name}
            aria-current={today.startsWith(month) ? 'date' : undefined}
            onClick={() => onMonth(month)}
            className="meadow-month"
          >
            <div className="meadow-small orchard-art"><SmallMeadow days={days} grown={grown} /></div>
            <span className="flex items-baseline justify-between gap-1.5 px-[11px] pt-[5px] pb-[7px]">
              <span className="text-[15.5px] font-semibold">{name}</span>
              <span className="text-[13.5px] whitespace-nowrap tabular-nums">{trees}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

function Goals({ day }: { day: DayData }) {
  const { sleep, water, steps } = goalProgress(day, day.goals)
  const { sleepGoalMin, waterGoalMl, stepGoal } = day.goals
  const goals = [
    { name: 'San', value: day.sleep ? formatDuration(sleep.value) : '–', goal: formatDuration(sleepGoalMin), part: sleep.value / sleepGoalMin, met: sleep.met },
    { name: 'Tekućina', value: formatNumber(water.value), goal: `${formatNumber(waterGoalMl)} ml`, part: water.value / waterGoalMl, met: water.met },
    { name: 'Koraci', value: day.steps ? formatNumber(steps.value) : '–', goal: formatNumber(stepGoal), part: steps.value / stepGoal, met: steps.met },
  ]
  return goals.map(({ name, value, goal, part, met }) => (
    <div key={name} role="group" aria-label={`Cilj: ${name}`} className={tile}>
      <div className="flex min-h-[22px] items-center justify-between text-[14px] text-muted">
        {name}
        {met && (
          <span role="img" aria-label="cilj ispunjen" className="grid size-[22px] place-items-center rounded-full bg-accent text-on-accent">
            <Icon name="check" className="size-3.5 stroke-[2.6]" />
          </span>
        )}
      </div>
      <p className="mt-px mb-[7px] text-[16.5px] font-semibold whitespace-nowrap">
        {value} <span className="text-[13.5px] font-[450] text-muted">/ {goal}</span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-active">
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.min(100, part * 100)}%` }} />
      </div>
    </div>
  ))
}

function Total({ title, stages }: { title: string; stages: Stage[] }) {
  const trees = stages.filter((s) => s === 3).length
  return (
    <div role="status" className={tile}>
      <p className="min-h-[22px] text-[14px] text-muted">{title}</p>
      <p className="mt-px mb-0.5 text-[16.5px] font-semibold">{countTrees(trees)}</p>
      <p className="text-[13.5px] text-muted">
        {stages.length ? describeOrchard(stages.filter((s) => s < 3)) : 'Prvi ispunjeni cilj donosi klicu'}
      </p>
    </div>
  )
}
