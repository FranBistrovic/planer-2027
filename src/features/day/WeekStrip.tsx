import { Link } from 'react-router'
import { addDays, formatDay, startOfWeek, type DateStr } from '../../domain/dates'
import { WEEKDAYS_SHORT } from '../../domain/medications'

export function WeekStrip({ date, today }: { date: DateStr; today: DateStr }) {
  const monday = startOfWeek(date)
  return (
    <div role="group" aria-label="Dani u tjednu" className="glass-still grid grid-cols-7 gap-1 !rounded-[18px] p-[5px]">
      {WEEKDAYS_SHORT.map((name, i) => {
        const day = addDays(monday, i)
        const selected = day === date
        const isToday = day === today
        const look = selected ? 'bg-accent text-on-accent' : isToday ? 'inset-ring-[1.5px] inset-ring-accent active:bg-active' : 'active:bg-active'
        return (
          <Link
            key={name}
            to={`/dan/${day}`}
            aria-current={selected ? 'date' : undefined}
            aria-label={formatDay(day) + (isToday ? ', danas' : '')}
            className={`relative flex min-h-[54px] flex-col items-center justify-center rounded-button pb-0.5 text-center ${look}`}
          >
            <span className={`text-[13px] leading-[15px] ${selected ? '' : 'text-muted'}`}>{name.toLowerCase()}</span>
            <span className="text-[20px] leading-[22px] font-semibold">{Number(day.slice(8))}</span>
            {isToday && <span className="absolute bottom-1 h-[3px] w-3.5 rounded-full bg-current" />}
          </Link>
        )
      })}
    </div>
  )
}
