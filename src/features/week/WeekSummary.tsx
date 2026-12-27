import type { ReactNode } from 'react'
import { formatDay, weekdayShort, type DateStr } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { formatDuration } from '../../domain/sleep'
import { average, type WeekDay } from '../../domain/week'
import { Icon, type IconName } from '../../ui/icons'
import { useLandscape } from './useColumns'

const ml = (value: number) => `${formatNumber(value)} ml`

/** San, tekućina, treninzi i lijekovi, poravnati sa stupcima dana. */
export function WeekRows({ days, today, medications }: { days: WeekDay[]; today: DateStr; medications: boolean }) {
  const rows: [icon: IconName, name: string, value: (day: WeekDay) => ReactNode][] = [
    ['moon', 'San', (d) => d.sleep !== undefined && formatDuration(d.sleep)],
    ['cup', 'Tekućina', (d) => d.water !== undefined && ml(d.water)],
    ['dumbbell', 'Treninzi', (d) => d.workouts.length > 0 && d.workouts.map((w) => (
      <span key={w.id} className="block">{w.type}, <span className="whitespace-nowrap">{w.durationMin} min</span></span>
    ))],
  ]
  if (medications) {
    rows.push(['pill', 'Lijekovi', (d) => [d.taken && `uzeto ${d.taken}`, d.unmarked && `nije označeno ${d.unmarked}`].filter(Boolean).join(', ')])
  }
  return rows.map(([icon, name, value]) => (
    <div key={name} role="group" aria-label={name} className="week-row week-metric">
      <div className="week-gutter"><Icon name={icon} className="size-[18px] text-accent" /></div>
      {days.map((day) => (
        <div key={day.date} className="min-w-0 pt-px pr-0.5 pl-[5px]">
          <span className="sr-only">{formatDay(day.date)}: </span>
          {value(day) || (day.date <= today && <><span aria-hidden="true" className="text-muted">–</span><span className="sr-only">bez unosa</span></>)}
        </div>
      ))}
    </div>
  ))
}

const HEIGHT = 72
/** Prostor iznad najvišeg stupca. */
const TOP = 4

interface ChartProps {
  days: WeekDay[]
  today: DateStr
  label: string
  value: (day: WeekDay) => number | undefined
  format: (value: number) => string
  /** Najmanji raspon osi, da mali unosi ne izgledaju veliki. */
  atLeast: number
  goal?: (day: WeekDay) => number
}

function Chart({ days, today, label, value, format, atLeast, goal }: ChartProps) {
  // Mjere slijede stvarnu širinu kartice, da tekst bude iste veličine u oba smjera.
  const width = useLandscape() ? 290 : 192
  const step = width / 7
  const values = days.map(value)
  const max = Math.max(atLeast, ...values.map((v) => v ?? 0), ...(goal ? days.map(goal) : []))
  const y = (v: number) => HEIGHT - (v / max) * (HEIGHT - TOP)
  const text = days.map((d, i) => `${weekdayShort(d.date)} ${values[i] === undefined ? 'bez unosa' : format(values[i])}`).join(', ')
  return (
    <svg className="week-chart" viewBox={`0 0 ${width} ${HEIGHT + 18}`} role="img" aria-label={`${label} po danima: ${text}`}>
      <path className="week-base" d={`M0 ${HEIGHT}H${width}`} />
      {days.map((d, i) => {
        const x = i * step + step / 2
        const v = values[i] ?? 0
        const corner = Math.min(4, HEIGHT - y(v))
        return (
          <g key={d.date}>
            {goal
              ? v > 0 && <path fill="var(--accent)" d={`M${x - 8} ${HEIGHT}V${y(v) + corner}q0 ${-corner} 4 ${-corner}h8q4 0 4 ${corner}V${HEIGHT}z`} />
              : Array.from({ length: Math.min(3, v) }, (_, k) => <circle key={k} cx={x} cy={HEIGHT - 12 - k * 20} r="8" fill="var(--accent)" />)}
            <text x={x} y={HEIGHT + 16} className={d.date === today ? 'is-today' : ''}>{weekdayShort(d.date)}</text>
          </g>
        )
      })}
      {/* Cilj se mogao promijeniti usred tjedna, pa svaki dan ima svoju crtu. */}
      {goal && <path className="week-goal" d={days.map((d, i) => `${i && goal(days[i - 1]) === goal(d) ? 'H' : `M${i * step} ${y(goal(d))}H`}${(i + 1) * step}`).join('')} />}
    </svg>
  )
}

function Card({ title, value, note, children }: { title: string; value: string; note: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="week-summary glass-still">
      <h2 className="text-[15px] font-[550]">{title}</h2>
      <p className="week-value">{value}</p>
      <p className="week-note">{note}</p>
      {children}
    </section>
  )
}

const entries = (days: number) => (days ? `iz ${days} dana s unosom` : 'još nema unosa')

export function WeekSummary({ days, today }: { days: WeekDay[]; today: DateStr }) {
  const sleep = average(days.map((d) => d.sleep))
  const water = average(days.map((d) => d.water))
  const workouts = days.flatMap((d) => d.workouts)
  const minutes = workouts.reduce((sum, w) => sum + w.durationMin, 0)
  return (
    <div className="week-summaries">
      <Card title="Prosječan san" value={sleep.value === undefined ? '–' : formatDuration(sleep.value)} note={entries(sleep.days)}>
        <Chart days={days} today={today} label="San" value={(d) => d.sleep} format={formatDuration} atLeast={600} goal={(d) => d.goals.sleepGoalMin} />
      </Card>
      <Card title="Prosječna tekućina" value={water.value === undefined ? '–' : ml(water.value)} note={entries(water.days)}>
        <Chart days={days} today={today} label="Tekućina" value={(d) => d.water} format={ml} atLeast={2500} goal={(d) => d.goals.waterGoalMl} />
      </Card>
      <Card title="Treninzi" value={String(workouts.length)} note={workouts.length ? `ukupno ${minutes} min` : 'još nema unosa'}>
        <Chart days={days} today={today} label="Treninzi" value={(d) => d.workouts.length || undefined} format={String} atLeast={3} />
      </Card>
    </div>
  )
}
