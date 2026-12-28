import type { Category, PlannerEvent } from '../../data/types'
import { addDays, formatDay, formatShort, startOfWeek, weekdayShort, type DateStr } from '../../domain/dates'
import { countOf } from '../../domain/numbers'
import { occurrenceKey, type Occurrence } from '../../domain/recurrence'
import { studyDay, studyKindName } from '../../domain/study'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { ItemIcon } from '../calendar/ItemIcon'

/** "09:00–10:30", "09:00" ili "cijeli dan". */
export const eventTime = ({ startTime, endTime }: PlannerEvent) =>
  startTime ? [startTime, endTime].filter(Boolean).join('–') : 'cijeli dan'

interface Props {
  day: DateStr
  today: DateStr
  events: PlannerEvent[]
  category: Category
  onDay: (date: DateStr) => void
  onEdit: (occurrence: Occurrence) => void
}

/** Traka tjedna i događaji odabranog dana. */
export function Schedule({ day, today, events, category, onDay, onEdit }: Props) {
  const monday = startOfWeek(day)
  const shown = studyDay(events, day)
  return (
    <section aria-label="Raspored" className="glass-still min-w-0 px-3 pt-2 pb-2.5 [grid-area:schedule]">
      <div className="flex items-center gap-1.5 pb-1.5 pl-1.5">
        <h2 className="text-[19px]">Raspored</h2>
        <p className="flex-1 pl-1.5 text-[15px] text-muted tabular-nums">{formatShort(monday, today)} – {formatShort(addDays(monday, 6), today)}</p>
        {day !== today && <Button className="px-3.5 text-[15px]" onClick={() => onDay(today)}>Danas</Button>}
        <Button aria-label="Prethodni tjedan" onClick={() => onDay(addDays(day, -7))}><Icon name="left" /></Button>
        <Button aria-label="Sljedeći tjedan" onClick={() => onDay(addDays(day, 7))}><Icon name="right" /></Button>
      </div>
      <div role="group" aria-label="Dani u tjednu" className="grid grid-cols-7 gap-1 tabular-nums">
        {Array.from({ length: 7 }, (_, i) => {
          const date = addDays(monday, i)
          const count = studyDay(events, date).length
          const selected = date === day
          const look = selected ? 'bg-accent text-on-accent' : `active:bg-active ${date === today ? 'inset-ring-[1.5px] inset-ring-accent' : ''}`
          return (
            <button
              key={i}
              type="button"
              aria-pressed={selected}
              aria-label={`${formatDay(date)}${date === today ? ', danas' : ''}, ${count ? countOf(count, 'događaj', 'događaja', 'događaja') : 'bez događaja'}`}
              onClick={() => onDay(date)}
              className={`relative flex h-[54px] min-w-0 flex-col items-center rounded-button pt-[5px] leading-[1.15] ${look}`}
            >
              <span className={`text-[13px] ${selected ? '' : 'text-muted'}`}>{weekdayShort(date)}</span>
              <span className="text-[18px] font-semibold">{Number(date.slice(8))}</span>
              {count > 0 && <span className={`absolute bottom-[5px] size-[5px] rounded-full ${selected ? 'bg-current' : 'bg-accent'}`} />}
            </button>
          )
        })}
      </div>
      <h3 className="px-1.5 pt-2.5 pb-[5px] text-[15px]">{day === today ? 'Danas' : formatDay(day)}</h3>
      {shown.length ? (
        <ul>
          {shown.map((occurrence) => {
            const { event, start, end } = occurrence
            const time = eventTime(event)
            const kind = studyKindName(event.studyKind)
            const details = [kind, end > start && `do ${formatShort(end, day)}`, event.note].filter(Boolean).join(' · ')
            return (
              <li key={occurrenceKey(occurrence)} className="flex border-t border-hair">
                <button
                  type="button"
                  aria-label={`Uredi događaj: ${event.title}, ${[time, kind].filter(Boolean).join(', ')}`}
                  onClick={() => onEdit(occurrence)}
                  className="flex min-h-[46px] min-w-0 flex-1 items-center gap-3 rounded-button px-1.5 py-[3px] text-left leading-tight active:bg-active"
                >
                  <span className="w-24 flex-none text-[15px] font-semibold whitespace-nowrap tabular-nums">{time}</span>
                  <span className="grid w-[18px] flex-none place-items-center">
                    {event.studyKind
                      ? <ItemIcon category={category} studyKind={event.studyKind} />
                      : <span className="h-[26px] w-[3px] rounded-full" style={{ background: `var(--n${category.shade})` }} />}
                  </span>
                  <span className="study-line min-w-0 flex-1 portrait:flex portrait:items-baseline portrait:justify-between portrait:gap-3.5">
                    <span className="block font-medium wrap-anywhere">{event.title}</span>
                    {details && <span className="block truncate text-[13.5px] text-muted portrait:max-w-[45%] portrait:flex-none">{details}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : <p className="border-t border-hair px-1.5 pt-2.5 pb-2 text-muted">Nema predavanja ni drugih događaja.</p>}
    </section>
  )
}
