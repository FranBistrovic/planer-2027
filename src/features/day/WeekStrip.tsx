import { Link } from 'react-router'
import { addDays, formatDay, startOfWeek, type DateStr } from '../../domain/dates'
import { WEEKDAYS_SHORT } from '../../domain/medications'

export function WeekStrip({ date, today }: { date: DateStr; today: DateStr }) {
  const monday = startOfWeek(date)
  return (
    <div role="group" aria-label="Dani u tjednu" className="glass-still grid grid-cols-7 gap-1 !rounded-[18px] p-[5px] tabular-nums">
      {WEEKDAYS_SHORT.map((name, i) => {
        const day = addDays(monday, i)
        const selected = day === date
        return (
          <Link
            key={name}
            to={`/dan/${day}`}
            aria-current={selected ? 'date' : undefined}
            aria-label={formatDay(day) + (day === today ? ', danas' : '')}
            className={`relative flex min-h-[50px] items-center justify-center gap-[7px] rounded-button ${selected ? 'bg-accent text-on-accent' : 'active:bg-active'}`}
          >
            <span className={`text-[14px] ${selected ? '' : 'text-muted'}`}>{name}</span>
            <span className="text-[18px] font-semibold">{Number(day.slice(8))}</span>
            {day === today && <span className="absolute bottom-[5px] h-[3px] w-3.5 rounded-full bg-current" />}
          </Link>
        )
      })}
    </div>
  )
}
