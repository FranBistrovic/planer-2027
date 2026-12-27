import { Link } from 'react-router'
import { formatDay, weekdayShort, type DateStr } from '../../domain/dates'
import { holidayOn } from '../../domain/holidays'

/** Zaglavlje s danima, koje pri pomicanju ostaje vidljivo. */
export function DayHeads({ dates, today }: { dates: DateStr[]; today: DateStr }) {
  return (
    <div className="week-row week-heads" data-heads>
      <span />
      {dates.map((date) => (
        <Link
          key={date}
          to={`/dan/${date}`}
          aria-label={`Otvori ${formatDay(date)}${date === today ? ', danas' : ''}`}
          aria-current={date === today ? 'date' : undefined}
          className={`week-head ${holidayOn(date) ? 'is-holiday' : ''}`}
        >
          <small>{weekdayShort(date)}</small>
          <b>{Number(date.slice(8))}</b>
        </Link>
      ))}
    </div>
  )
}
