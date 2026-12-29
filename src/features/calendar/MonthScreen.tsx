import { useLayoutEffect, useMemo, useRef } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { useAgenda, type Agenda } from '../../data/events'
import { categoryLooks, itemsByDay, monthGrid, weekOfMonth } from '../../domain/calendar'
import { addMonths, datesOfMonth, formatMonth, isMonthStr, type DateStr } from '../../domain/dates'
import { holidayOn } from '../../domain/holidays'
import { WEEKDAYS_SHORT } from '../../domain/medications'
import { GlassCard } from '../../ui/GlassCard'
import { useToday } from '../../ui/useToday'
import { usePhone } from '../../ui/usePhone'
import { PhoneMonth } from './PhoneMonth'
import { CalendarHeader } from './CalendarHeader'
import { dayLabel } from './dayLabel'
import { ItemIcon, Legend } from './ItemIcon'

export function MonthScreen() {
  const { month } = useParams()
  const today = useToday()
  const agenda = useAgenda()
  const phone = usePhone()
  const { key } = useLocation()
  const current = `/mjesec/${today.slice(0, 7)}`
  if (!isMonthStr(month)) return <Navigate to={current} replace />

  return (
    <div className="month-screen">
      <CalendarHeader
        title={formatMonth(month)}
        view="month"
        nav={{
          previous: { to: `/mjesec/${addMonths(month, -1)}`, label: 'Prethodni mjesec' },
          next: { to: `/mjesec/${addMonths(month, 1)}`, label: 'Sljedeći mjesec' },
          current,
        }}
        week={weekOfMonth(month, today)}
        month={month}
        newDate={today.startsWith(month) ? today : `${month}-01`}
        today={today}
        categories={agenda?.categories}
      />
      {phone ? agenda && <PhoneMonth key={key} month={month} today={today} {...agenda} /> : (
        <GlassCard aria-label="Dani u mjesecu" className="flex min-h-0 flex-1 flex-col p-2">
          {agenda && <MonthGrid month={month} today={today} {...agenda} />}
        </GlassCard>
      )}
    </div>
  )
}

function MonthGrid({ month, today, categories, events, tasks, trips, deals }: Agenda & { month: string; today: DateStr }) {
  const dates = useMemo(() => monthGrid(datesOfMonth(month)), [month])
  const days = useMemo(() => itemsByDay(events, tasks, trips, dates[0], dates.at(-1)!, deals), [events, tasks, trips, deals, dates])
  const byId = useMemo(() => categoryLooks(categories), [categories])
  const grid = useFit()
  const any = dates.some((d) => d.startsWith(month) && days.has(d))

  return (
    <>
      <div aria-hidden="true" className="grid grid-cols-7 pt-0.5 pb-1.5 text-center text-[14px] font-medium text-muted">
        {WEEKDAYS_SHORT.map((name) => <span key={name}>{name}</span>)}
      </div>
      <div ref={grid} className="month-grid">
        {dates.map((date) => {
          const items = days.get(date) ?? []
          const holiday = holidayOn(date)
          return (
            <Link
              key={date}
              to={`/dan/${date}`}
              aria-label={dayLabel(date, today, items, byId)}
              aria-current={date === today ? 'date' : undefined}
              className={`month-day ${date.startsWith(month) ? '' : 'is-outside'} ${holiday ? 'is-holiday' : ''}`}
            >
              <span className="day-number">{Number(date.slice(8))}</span>
              {holiday && <span className="month-holiday">{holiday.name}</span>}
              {items.map((i) => (
                <span key={i.key} data-item className={`month-item ${i.done ? 'is-done' : ''}`}>
                  <ItemIcon category={byId.get(i.categoryId)} task={i.kind === 'task'} studyKind={i.studyKind} />
                  <span className="month-title">{i.title}</span>
                </span>
              ))}
              <span data-more hidden className="month-more" />
            </Link>
          )
        })}
      </div>
      {any ? <Legend items={days} /> : (
        <p className="px-1.5 pt-2 pb-0.5 text-[14px]">Ovaj mjesec još nema događaja ni obaveza. Dodirni dan ili gumb „Događaj“ za prvi unos.</p>
      )}
    </>
  )
}

/**
 * Mjesec uvijek stane na ekran, pa dan prikazuje onoliko stavki koliko stane, a
 * ostalo je "+ još n". Mjeri se iscrtana visina, jer naslovi zauzimaju 1 do 3 retka.
 */
function useFit() {
  const grid = useRef<HTMLDivElement>(null)
  const fit = () => {
    const cells = [...grid.current!.children].map((cell) => ({
      cell,
      items: [...cell.querySelectorAll<HTMLElement>('[data-item]')],
      more: cell.querySelector<HTMLElement>('[data-more]')!,
    }))
    for (const { items, more } of cells) {
      for (const item of items) item.hidden = false
      more.hidden = false
      more.textContent = '+ još'
    }
    // Sva mjerenja prije skrivanja, da se raspored računa samo jednom.
    const counts = cells.map(({ cell, items, more }) => {
      const limit = cell.getBoundingClientRect().bottom - 4
      const bottoms = items.map((i) => i.getBoundingClientRect().bottom)
      if (!bottoms.length || bottoms.at(-1)! <= limit) return items.length
      const reserved = more.getBoundingClientRect().height + 3
      return bottoms.filter((b) => b + reserved <= limit).length
    })
    cells.forEach(({ items, more }, i) => {
      items.forEach((item, k) => { item.hidden = k >= counts[i] })
      const rest = items.length - counts[i]
      more.hidden = !rest
      more.textContent = rest ? `+ još ${rest}` : ''
    })
  }
  useLayoutEffect(fit)
  useLayoutEffect(() => {
    let active = true
    const observer = new ResizeObserver(() => fit())
    observer.observe(grid.current!)
    void document.fonts.ready.then(() => { if (active) fit() })
    return () => { active = false; observer.disconnect() }
  }, [])
  return grid
}
