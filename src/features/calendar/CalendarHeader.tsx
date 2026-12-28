import { useState } from 'react'
import { Link } from 'react-router'
import type { Category } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { PeriodControls, type PeriodNav } from '../../ui/ScreenHeader'
import { ItemDialog, type ItemTarget } from '../events/ItemDialog'

interface Props {
  title: string
  subtitle?: string
  view: 'week' | 'month' | 'year'
  nav: PeriodNav
  /** Kamo vodi svaki prikaz, da se zadrži razdoblje koje se gleda. */
  week: DateStr
  month: string
  /** Dan ponuđen za novi događaj. */
  newDate: DateStr
  today: DateStr
  categories: Category[] | undefined
}

export function CalendarHeader({ title, subtitle, view, nav, week, month, newDate, today, categories }: Props) {
  const [adding, setAdding] = useState<ItemTarget>()
  const views = [
    ['week', 'Tjedan', `/tjedan/${week}`],
    ['month', 'Mjesec', `/mjesec/${month}`],
    ['year', 'Godina', `/godina/${month.slice(0, 4)}`],
  ] as const
  return (
    <header className="calendar-header">
      <div className="min-w-0 [grid-area:title]">
        <h1 className="text-[31px] tracking-[-.022em] landscape:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-muted">{subtitle}</p>}
      </div>
      <div role="group" aria-label="Prikaz kalendara" className="grid max-w-[380px] grid-cols-3 gap-1 rounded-group bg-active p-1 [grid-area:views]">
        {views.map(([key, label, to]) => (
          <Link
            key={key}
            to={to}
            // Godina i Tjedan pamte mjesec iz kojeg su otvoreni.
            state={{ month }}
            aria-current={key === view ? 'true' : undefined}
            className={`grid min-h-11 place-items-center rounded-button text-[15px] font-[550] ${key === view ? 'bg-accent text-on-accent' : ''}`}
          >
            {label}
          </Link>
        ))}
      </div>
      <div className="[grid-area:period]"><PeriodControls nav={nav} /></div>
      <Button
        variant="primary"
        aria-label="Dodaj događaj"
        disabled={!categories?.length}
        className="grid-flow-col justify-center gap-[7px] px-3.5 text-[15px] [grid-area:add]"
        onClick={() => setAdding({ create: 'event', date: newDate, categoryId: categories![0].id })}
      >
        <Icon name="plus" className="size-[18px]" />Događaj
      </Button>
      <ItemDialog target={adding} categories={categories ?? []} today={today} onClose={() => setAdding(undefined)} />
    </header>
  )
}
