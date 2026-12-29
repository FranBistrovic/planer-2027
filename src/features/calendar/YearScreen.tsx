import { useEffect, useMemo } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { useAgenda, type Agenda } from '../../data/events'
import { categoryLooks, itemsByDay, monthOfYear, weekOfMonth } from '../../domain/calendar'
import { datesOfMonth, isYearStr, monthName, weekdayIndex, type DateStr } from '../../domain/dates'
import { holidayOn, holidaysOf } from '../../domain/holidays'
import { WEEKDAYS_SHORT } from '../../domain/medications'
import { Icon } from '../../ui/icons'
import { useToday } from '../../ui/useToday'
import { CalendarHeader } from './CalendarHeader'
import { dayLabel } from './dayLabel'
import { ItemIcon, Legend } from './ItemIcon'

export function YearScreen() {
  const { year } = useParams()
  const today = useToday()
  const agenda = useAgenda()
  const { state } = useLocation() as { state: { month?: string } | null }
  const current = `/godina/${today.slice(0, 4)}`
  if (!isYearStr(year)) return <Navigate to={current} replace />

  const shift = (n: number) => `/godina/${String(Number(year) + n).padStart(4, '0')}`
  const month = monthOfYear(year, today, state?.month)
  return (
    <>
      <CalendarHeader
        title={`${Number(year)}.`}
        view="year"
        nav={{
          previous: { to: shift(-1), label: 'Prethodna godina' },
          next: { to: shift(1), label: 'Sljedeća godina' },
          current,
        }}
        week={weekOfMonth(month, today)}
        month={month}
        newDate={today.startsWith(year) ? today : `${year}-01-01`}
        today={today}
        categories={agenda?.categories}
      />
      {agenda && <Months key={year} year={year} month={month} today={today} {...agenda} />}
    </>
  )
}

interface MonthsProps extends Agenda {
  year: string
  /** Mjesec na kojem se godina otvara. */
  month: string
  today: DateStr
}

function Months({ year, month, today, categories, events, tasks, trips, deals }: MonthsProps) {
  const days = useMemo(() => itemsByDay(events, tasks, trips, `${year}-01-01`, `${year}-12-31`, deals), [events, tasks, trips, deals, year])
  const byId = useMemo(() => categoryLooks(categories), [categories])
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)

  // Godina se pomiče, pa se otvara na mjesecu koji se gledao. Prvi redak već je vidljiv.
  useEffect(() => { document.getElementById(`m-${month}`)?.scrollIntoView({ block: 'nearest' }) }, [])

  return (
    <>
      <div className="year-grid">
        {months.map((m) => {
          const holidays = [...holidaysOf(year)].filter(([date]) => date.startsWith(m))
          return (
            <section key={m} id={`m-${m}`} aria-label={monthName(m)} className="year-month glass-still">
              <h2 className="text-[18px]">
                <Link to={`/mjesec/${m}`} aria-label={`Otvori ${monthName(m).toLowerCase()}`} className="flex min-h-11 items-center justify-between rounded-button px-2 active:bg-active">
                  {monthName(m)}<Icon name="right" className="size-[17px] text-accent" />
                </Link>
              </h2>
              <div className="grid grid-cols-7 text-center">
                {WEEKDAYS_SHORT.map((name) => <span key={name} aria-hidden="true" className="pb-0.5 text-[12.5px] text-muted">{name}</span>)}
                {datesOfMonth(m).map((date, i) => {
                  const items = days.get(date) ?? []
                  const used = [...new Set(items.map((item) => item.categoryId))]
                  // Stanu dvije sličice, odnosno jedna i broj ostalih kategorija.
                  const shown = used.slice(0, used.length > 2 ? 1 : 2)
                  return (
                    <Link
                      key={date}
                      to={`/dan/${date}`}
                      style={i ? undefined : { gridColumn: weekdayIndex(date) + 1 }}
                      aria-label={dayLabel(date, today, items, byId)}
                      aria-current={date === today ? 'date' : undefined}
                      className={`year-day ${holidayOn(date) ? 'is-holiday' : ''}`}
                    >
                      <span className="day-number">{i + 1}</span>
                      <span className="flex h-[17px] items-center gap-px text-[11.5px] font-semibold text-muted">
                        {shown.map((id) => (
                          <ItemIcon key={id} category={byId.get(id)} task={items.every((item) => item.categoryId !== id || item.kind === 'task')} />
                        ))}
                        {used.length > 2 && `+${used.length - 1}`}
                      </span>
                    </Link>
                  )
                })}
              </div>
              {holidays.length > 0 && (
                <p className="px-2 pt-1.5 text-[13px] text-muted">{holidays.map(([date, h]) => `${Number(date.slice(8))}. ${h.name}`).join(', ')}</p>
              )}
            </section>
          )
        })}
      </div>
      <Legend><span><b className="year-key">1</b> Blagdan</span></Legend>
    </>
  )
}
