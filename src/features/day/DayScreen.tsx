import { useEffect, useRef } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { useCategories } from '../../data/categories'
import { addDays, formatDay, isDateStr } from '../../domain/dates'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { GlassCard } from '../../ui/GlassCard'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { useToday } from '../../ui/useToday'

export function DayScreen() {
  const { date } = useParams()
  const today = useToday()
  const navigate = useNavigate()
  const categories = useCategories()

  // Ako je bio prikazan današnji dan, a u međuvremenu je prošla ponoć, prelazi na novi.
  const previousToday = useRef(today)
  useEffect(() => {
    if (previousToday.current === today) return
    if (date === previousToday.current) navigate(`/dan/${today}`, { replace: true })
    previousToday.current = today
  }, [today, date, navigate])

  if (!isDateStr(date)) return <Navigate to={`/dan/${today}`} replace />

  return (
    <>
      <ScreenHeader
        title={formatDay(date)}
        subtitle={date.slice(0, 4) === today.slice(0, 4) ? undefined : `${date.slice(0, 4)}.`}
        nav={{
          previous: { to: `/dan/${addDays(date, -1)}`, label: 'Prethodni dan' },
          next: { to: `/dan/${addDays(date, 1)}`, label: 'Sljedeći dan' },
          current: `/dan/${today}`,
        }}
      />
      <GlassCard aria-labelledby="obaveze" className="flex flex-1 flex-col gap-3 p-4">
        <div className="px-1 py-0.5">
          <h2 id="obaveze" className="text-[23px]">Obaveze</h2>
          <p className="mt-0.5 text-[15px] text-muted">Unos obaveza stiže uskoro. Kategorije su već spremne.</p>
        </div>
        <ul className="grid grid-cols-2 gap-3 landscape:grid-cols-3">
          {categories?.map((c) => (
            <li key={c.id} className="flex min-h-[60px] items-center gap-2.5 rounded-group bg-fill px-3.5 shadow-hairline">
              <CategoryIcon icon={c.icon} shade={c.shade} />
              <h3 className="text-[17px]">{c.name}</h3>
            </li>
          ))}
        </ul>
      </GlassCard>
    </>
  )
}
