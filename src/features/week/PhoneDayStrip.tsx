import type { CalendarItem } from '../../domain/calendar'
import { formatDay, weekdayShort, type DateStr } from '../../domain/dates'
import { holidayOn } from '../../domain/holidays'

interface Props { dates: DateStr[]; today: DateStr; picked: number; items: Map<DateStr, CalendarItem[]>; onPick: (day: number) => void }

/** Traka tjedna na iPhoneu: ostaje pri vrhu i bira dan u satnici. Točka znači da dan nešto ima. */
export function PhoneDayStrip({ dates, today, picked, items, onPick }: Props) {
  return (
    <div role="group" aria-label="Dan u satnici" data-heads className="phone-strip">
      {dates.map((date, i) => {
        const count = items.get(date)?.length ?? 0
        return (
          <button
            key={date}
            type="button"
            aria-pressed={i === picked}
            aria-current={date === today ? 'date' : undefined}
            aria-label={`${formatDay(date)}${date === today ? ', danas' : ''}${count ? `, stavki: ${count}` : ''}`}
            className={holidayOn(date) ? 'is-holiday' : ''}
            onClick={() => onPick(i)}
          >
            <small>{weekdayShort(date).toLowerCase()}</small>
            <b>{Number(date.slice(8))}</b>
            <i data-any={count ? '' : undefined} />
          </button>
        )
      })}
    </div>
  )
}
