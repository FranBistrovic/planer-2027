import { useState, type CSSProperties } from 'react'
import type { CalendarItem, CategoryLook } from '../../domain/calendar'
import { formatDay, type DateStr } from '../../domain/dates'
import { holidayOn } from '../../domain/holidays'
import { softHyphens } from '../../domain/hyphens'
import { studyKindName } from '../../domain/study'
import type { WeekDay } from '../../domain/week'
import { Icon } from '../../ui/icons'
import { ItemIcon } from '../calendar/ItemIcon'

interface Props {
  days: WeekDay[]
  items: Map<DateStr, CalendarItem[]>
  categories: Map<string, CategoryLook>
  empty: boolean
  onOpen: (item: CalendarItem) => void
}

/** Više od ovoga skraćuje se na dvije stavke i "+n". */
const MOST = 3

export const shadeStyle = (category: CategoryLook | undefined) => ({ '--week-shade': `var(--n${category?.shade ?? 4})` }) as CSSProperties

/** Blagdani, putovanja, dogovori, cjelodnevni događaji i obaveze bez vremena. */
export function AllDayRow({ days, items, categories, empty, onOpen }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <div className="week-row week-allday">
      <div className="week-gutter"><Icon name="day" className="size-[19px]" /></div>
      {empty ? (
        <p className="col-span-7 px-1.5 py-2 text-[15px]">Ovaj tjedan još nema unosa. Dodirni prazno mjesto u satnici za prvi događaj.</p>
      ) : days.map(({ date }) => {
        const holiday = holidayOn(date)
        const all = (items.get(date) ?? []).filter((i) => !i.time)
        const count = all.length + (holiday ? 1 : 0)
        const shown = open || count <= MOST ? all : all.slice(0, holiday ? 1 : 2)
        const rest = all.length - shown.length
        return (
          <div key={date} className="grid min-w-0 content-start gap-[3px] px-0.5">
            {holiday && <p className="week-holiday">{softHyphens(holiday.name)}</p>}
            {shown.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`week-item ${item.done ? 'is-done' : ''}`}
                style={shadeStyle(categories.get(item.categoryId))}
                aria-label={[
                  `${categories.get(item.categoryId)?.name ?? ''}: ${item.title}`,
                  studyKindName(item.studyKind),
                  item.kind === 'deal' ? 'rok' : item.kind !== 'task' ? 'cijeli dan' : item.done ? 'obaveza, gotovo' : 'obaveza bez vremena',
                  formatDay(date),
                ].filter(Boolean).join(', ')}
                onClick={() => onOpen(item)}
              >
                <ItemIcon category={categories.get(item.categoryId)} task={item.kind === 'task'} studyKind={item.studyKind} />
                <span className="week-title">{softHyphens(item.title)}</span>
              </button>
            ))}
            {count > MOST && (
              <button
                type="button"
                className="week-more"
                aria-expanded={open}
                aria-label={open ? `Prikaži manje, ${formatDay(date)}` : `Prikaži još ${rest}, ${formatDay(date)}`}
                onClick={() => setOpen(!open)}
              >
                {open ? 'Manje' : `+${rest}`}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
