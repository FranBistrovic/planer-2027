import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { useLatest } from '../../data/live'
import { useMoods } from '../../data/moods'
import type { Mood, MoodScore } from '../../data/types'
import { addMonths, datesOfMonth, formatDay, formatMonth, isDateStr, isMonthStr, monthName, weekdayIndex, type DateStr } from '../../domain/dates'
import { WEEKDAYS_SHORT } from '../../domain/medications'
import { countMoods, describeMoods } from '../../domain/moods'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { PeriodControls } from '../../ui/ScreenHeader'
import { useToday } from '../../ui/useToday'
import { MoodFace, MOODS } from '../day/moods'

/** Smajlići jednog mjeseca i usporedba s prethodnim. */
export function MoodScreen() {
  const { month } = useParams()
  const [search] = useSearchParams()
  const today = useToday()
  const valid = isMonthStr(month)
  const shown = valid ? month : today.slice(0, 7)
  const loaded = useLatest(useMoods(shown))
  // Dan Self carea s kojeg je pregled otvoren, da se na njega može vratiti.
  const day = search.get('dan') ?? undefined
  const from = isDateStr(day) ? `?dan=${day}` : ''
  const path = (m: string) => `/raspolozenje/${m}${from}`
  if (!valid) return <Navigate to={path(shown)} replace />

  return (
    <>
      <header className="phone-stack flex min-h-[52px] items-center gap-3.5 px-1 py-1">
        <Link
          to={`/self-care/${isDateStr(day) ? day : today}`}
          aria-label="Natrag na Self care"
          className="grid size-11 flex-none place-items-center rounded-button bg-fill shadow-hairline active:bg-active"
        >
          <Icon name="left" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-[31px] tracking-[-.022em] landscape:text-[28px]">Raspoloženje</h1>
          <p className="mt-0.5 text-muted">{formatMonth(month)}</p>
        </div>
        <PeriodControls
          nav={{
            previous: { to: path(addMonths(month, -1)), label: 'Prethodni mjesec' },
            next: { to: path(addMonths(month, 1)), label: 'Sljedeći mjesec' },
            current: path(today.slice(0, 7)),
          }}
        />
      </header>
      {loaded && (
        <div className="mood-columns">
          <MoodCalendar month={loaded.month} moods={loaded.moods} today={today} />
          <MoodComparison month={loaded.month} moods={loaded.moods} />
        </div>
      )}
    </>
  )
}

function MoodCalendar({ month, moods, today }: { month: string; moods: Mood[]; today: DateStr }) {
  const scores = new Map(moods.map((m) => [m.date, m.score]))
  return (
    <GlassCard aria-label="Dani u mjesecu" className="flex min-w-0 flex-1 flex-col p-2">
      <div aria-hidden="true" className="grid grid-cols-7 pt-0.5 pb-1.5 text-center text-[14px] font-medium text-muted">
        {WEEKDAYS_SHORT.map((name) => <span key={name}>{name}</span>)}
      </div>
      <div className="mood-grid">
        {datesOfMonth(month).map((date, i) => {
          const score = scores.get(date)
          const future = date > today
          return (
            <Link
              key={date}
              to={`/dan/${date}`}
              style={i ? undefined : { gridColumn: weekdayIndex(date) + 1 }}
              aria-current={date === today ? 'date' : undefined}
              aria-label={`${formatDay(date)}${date === today ? ', danas' : ''}${score ? `: ${MOODS[score - 1].name}` : future ? '' : ': bez unosa'}`}
              className={`mood-day ${future ? 'is-future' : ''}`}
            >
              <span className="day-number">{i + 1}</span>
              {score && <MoodFace score={score} className="mood-face" />}
            </Link>
          )
        })}
      </div>
    </GlassCard>
  )
}

const BEST_FIRST: MoodScore[] = [5, 4, 3, 2, 1]

function MoodComparison({ month, moods }: { month: string; moods: Mood[] }) {
  const previous = addMonths(month, -1)
  const now = countMoods(moods, month)
  const before = countMoods(moods, previous)
  const most = Math.max(1, ...Object.values(now), ...Object.values(before))
  return (
    <section aria-labelledby="usporedba" className="mood-comparison glass-still">
      <h2 id="usporedba" className="text-[19px]">Koliko je bilo kojih dana</h2>
      <p className="mt-0.5 text-[15px] text-balance text-muted">{describeMoods(moods, month)}</p>
      <table>
        <colgroup><col className="is-name" /><col /><col className="is-count" /><col className="is-count is-previous" /></colgroup>
        <thead>
          <tr>
            <th scope="col">Dan</th>
            <th scope="col" colSpan={2}><i className="mood-bar" />{monthName(month)}</th>
            <th scope="col"><i className="mood-bar is-previous" />{monthName(previous)}</th>
          </tr>
        </thead>
        <tbody>
          {BEST_FIRST.map((score) => (
            <tr key={score}>
              <th scope="row">
                <span className="flex items-center gap-2.5"><MoodFace score={score} className="size-[34px] flex-none" />{MOODS[score - 1].name}</span>
              </th>
              <td aria-hidden="true" className="pl-1">
                <span className="mood-bar" style={{ width: `${(now[score] / most) * 100}%` }} />
                <span className="mood-bar is-previous mt-[3px]" style={{ width: `${(before[score] / most) * 100}%` }} />
              </td>
              <td>{now[score]}</td>
              <td className="is-previous">{before[score]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
