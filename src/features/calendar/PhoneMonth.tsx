import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Agenda } from '../../data/events'
import { categoryLooks, itemsByDay, monthGrid, type CalendarItem } from '../../domain/calendar'
import { datesOfMonth, formatDay, type DateStr } from '../../domain/dates'
import { holidayOn } from '../../domain/holidays'
import { WEEKDAYS_SHORT } from '../../domain/medications'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { ItemDialog, type ItemTarget } from '../events/ItemDialog'
import { DayItems } from './DayItems'
import { dayLabel } from './dayLabel'
import { ItemIcon, Legend } from './ItemIcon'

/** Mjesec na iPhoneu: u danu su samo oznake, a dodirnuti dan otvara se ispod. */
export function PhoneMonth({ month, today, categories, events, tasks, trips, deals }: Agenda & { month: string; today: DateStr }) {
  const navigate = useNavigate()
  const [picked, setPicked] = useState<DateStr>()
  const [target, setTarget] = useState<ItemTarget>()
  const dates = useMemo(() => monthGrid(datesOfMonth(month)), [month])
  const days = useMemo(() => itemsByDay(events, tasks, trips, dates[0], dates.at(-1)!, deals), [events, tasks, trips, deals, dates])
  const byId = useMemo(() => categoryLooks(categories), [categories])
  const selected = picked && dates.includes(picked) ? picked : today.startsWith(month) ? today : `${month}-01`
  const items = days.get(selected) ?? []
  const holiday = holidayOn(selected)

  function open({ key, kind }: CalendarItem) {
    if (kind === 'trip') return void navigate(`/zelje/${key}`)
    if (kind === 'deal') return void navigate(`/zelje?dogovor=${key}`)
    if (kind === 'task') {
      const task = tasks.find((t) => t.id === key)
      return setTarget(task && { task })
    }
    const [id, start] = key.split(' ')
    const event = events.find((e) => e.id === id)
    if (event) setTarget({ event, start })
  }

  return (
    <>
      <section aria-label="Dani u mjesecu" className="glass px-1 pt-2 pb-1.5">
        <div aria-hidden="true" className="grid grid-cols-7 pb-1 text-center text-[13px] font-medium text-muted">
          {WEEKDAYS_SHORT.map((name) => <span key={name}>{name}</span>)}
        </div>
        <div className="grid grid-cols-7">
          {dates.map((date) => {
            const all = days.get(date) ?? []
            const shown = all.slice(0, all.length > 3 ? 2 : 3)
            return (
              <button
                key={date}
                type="button"
                aria-label={dayLabel(date, today, all, byId)}
                aria-pressed={date === selected}
                aria-current={date === today ? 'date' : undefined}
                className={`mark-day ${date.startsWith(month) ? '' : 'is-outside'} ${holidayOn(date) ? 'is-holiday' : ''}`}
                onClick={() => setPicked(date)}
              >
                <span className="day-number">{Number(date.slice(8))}</span>
                <span className="mark-row">
                  {shown.map((i) => <ItemIcon key={i.key} category={byId.get(i.categoryId)} task={i.kind === 'task'} studyKind={i.studyKind} />)}
                  {all.length > 3 && <span>+{all.length - 2}</span>}
                </span>
              </button>
            )
          })}
        </div>
      </section>
      <section aria-labelledby="odabrani-dan" className="glass px-4 pt-2.5 pb-2">
        <div className="flex items-center justify-between gap-2">
          <h2 id="odabrani-dan" role="status" className="min-w-0 text-[18px]">
            <Link to={`/dan/${selected}`} className="flex min-h-11 items-center gap-1">{formatDay(selected)}<Icon name="right" className="size-[17px] text-accent" /></Link>
          </h2>
          <Button aria-label="Dodaj događaj na ovaj dan" onClick={() => setTarget({ create: 'event', date: selected, categoryId: categories[0].id })}><Icon name="plus" className="size-5 text-accent" /></Button>
        </div>
        {holiday && <p className="pb-1.5 text-[15px] font-semibold text-[var(--holiday)]">{holiday.fullName ?? holiday.name}</p>}
        {items.length ? <DayItems items={items} categories={byId} onOpen={open} /> : <p className="pt-1 pb-3 text-[15px] text-muted">Nema događaja ni obaveza.</p>}
      </section>
      <Legend items={days} />
      <ItemDialog target={target} categories={categories} today={today} onClose={() => setTarget(undefined)} />
    </>
  )
}
