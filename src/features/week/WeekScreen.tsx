import { useMemo, useState, type CSSProperties } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { moveEvent, moveOccurrence, useAgenda, type Agenda } from '../../data/events'
import { useLatest } from '../../data/live'
import { updateTask } from '../../data/tasks'
import { useWeek } from '../../data/week'
import { categoryLooks, itemsByDay, monthOfWeek, type CalendarItem } from '../../domain/calendar'
import { addDays, diffDays, formatDay, formatWeek, isDateStr, startOfWeek, type DateStr } from '../../domain/dates'
import { eventError } from '../../domain/events'
import { holidayOn } from '../../domain/holidays'
import { toMinutes, toTime } from '../../domain/sleep'
import { movedMessage } from '../../domain/tasks'
import { movedPosition, summarizeDays, weekSlots, type Slot, type WeekRecords } from '../../domain/week'
import { GlassCard } from '../../ui/GlassCard'
import { saved, showToast } from '../../ui/toast'
import { useToday } from '../../ui/useToday'
import { CalendarHeader } from '../calendar/CalendarHeader'
import { Legend } from '../calendar/ItemIcon'
import { ItemDialog, type ItemTarget } from '../events/ItemDialog'
import { AllDayRow } from './AllDayRow'
import { DayHeads } from './DayHeads'
import { MoveDialog, type Move } from './MoveDialog'
import { TimeGrid } from './TimeGrid'
import { usePhone } from '../../ui/usePhone'
import { PhoneDayStrip } from './PhoneDayStrip'
import { DayItems } from '../calendar/DayItems'
import { Link } from 'react-router'
import { Icon } from '../../ui/icons'
import { useColumns } from './useColumns'
import { WeekRows, WeekSummary } from './WeekSummary'

export function WeekScreen() {
  const { monday } = useParams()
  const today = useToday()
  const agenda = useAgenda()
  const valid = isDateStr(monday) ? startOfWeek(monday) : startOfWeek(today)
  // Dok se novi tjedan učitava, ispod zaglavlja ostaje prethodni, bez praznog međukoraka.
  const records = useLatest(useWeek(valid))
  const { state, key } = useLocation() as { state: { month?: string } | null; key: string }
  const phone = usePhone()
  if (monday !== valid) return <Navigate to={`/tjedan/${valid}`} replace />

  const { range, years } = formatWeek(monday)
  return (
    <>
      <CalendarHeader
        title={range}
        subtitle={years}
        view="week"
        nav={{
          previous: { to: `/tjedan/${addDays(monday, -7)}`, label: 'Prethodni tjedan' },
          next: { to: `/tjedan/${addDays(monday, 7)}`, label: 'Sljedeći tjedan' },
          current: `/tjedan/${startOfWeek(today)}`,
        }}
        week={monday}
        month={monthOfWeek(monday, today, state?.month)}
        newDate={startOfWeek(today) === monday ? today : monday}
        today={today}
        categories={agenda?.categories}
      />
      {agenda && records && <Week key={records.monday + (phone ? key : '')} today={today} records={records} {...agenda} />}
    </>
  )
}

function Week({ today, records, categories, events, tasks, trips, deals }: Agenda & { today: DateStr; records: WeekRecords }) {
  const { monday } = records
  const navigate = useNavigate()
  const [target, setTarget] = useState<ItemTarget>()
  const phone = usePhone()
  const [picked, setPicked] = useState(startOfWeek(today) === monday ? diffDays(monday, today) : 0)
  const [moving, setMoving] = useState<Move>()
  const byId = useMemo(() => categoryLooks(categories), [categories])
  const slots = useMemo(() => weekSlots(events, tasks, monday), [events, tasks, monday])
  const items = useMemo(() => itemsByDay(events, tasks, trips, monday, addDays(monday, 6), deals), [events, tasks, trips, deals, monday])
  const days = useMemo(() => summarizeDays(records, today), [records, today])
  const { ref, columns, compact } = useColumns(slots)

  const eventOf = (key: string) => {
    const [id, start] = key.split(' ')
    return { event: events.find((e) => e.id === id), start }
  }

  function open({ key, kind }: Pick<CalendarItem, 'key' | 'kind'>) {
    if (kind === 'trip') return void navigate(`/zelje/${key}`)
    if (kind === 'deal') return void navigate(`/zelje?dogovor=${key}`)
    if (kind === 'task') {
      const task = tasks.find((t) => t.id === key)
      return setTarget(task && { task })
    }
    const { event, start } = eventOf(key)
    if (event) setTarget({ event, start })
  }

  function create(day: number, minutes: number) {
    const end = minutes + 60
    setTarget({
      create: 'event', date: addDays(monday, day), categoryId: categories[0].id, startTime: toTime(minutes), endTime: end < 24 * 60 ? toTime(end) : undefined,
    })
  }

  async function run(action: Promise<() => Promise<void>>, message: string) {
    let undo: (() => Promise<void>) | undefined
    if (await saved(action.then((u) => { undo = u }))) showToast(message, () => { void saved(undo!()) })
  }

  function move(slot: Slot, dayShift: number, minuteShift: number) {
    if (slot.kind === 'task') {
      const task = tasks.find((t) => t.id === slot.key)
      if (!task?.date || !task.time) return
      const { id, date, time } = task
      const next = { date: addDays(date, dayShift), time: toTime(toMinutes(time) + minuteShift) }
      void run(updateTask(id, next).then(() => () => updateTask(id, { date, time })), movedTo(next.date, next.time))
      return
    }
    const { event, start } = eventOf(slot.key)
    if (!event) return
    const { date, startTime } = movedPosition(event, start, dayShift, minuteShift)
    const message = movedTo(date, startTime!)
    if (!event.recurrence) return void run(moveEvent(event.id, dayShift, minuteShift), message)
    setMoving({
      event, start, date, time: startTime!, returning: dayShift ? event.excludedDates : [],
      one: () => void run(moveOccurrence(event.id, start, dayShift, minuteShift), message),
      all: () => {
        const problem = eventError({ ...event, ...movedPosition(event, event.date, dayShift, minuteShift), recurrence: { freq: event.recurrence!.freq } })
        if (problem) showToast(problem)
        else void run(moveEvent(event.id, dayShift, minuteShift), 'Cijeli niz je premješten')
      },
    })
  }

  const empty = !items.size && !days.some((d) => holidayOn(d.date) || d.sleep !== undefined || d.water !== undefined || d.workouts.length || d.taken)

  const day = days[picked]
  const allDay = (items.get(day.date) ?? []).filter((i) => !i.time)
  const holiday = holidayOn(day.date)
  return (
    <>
      {phone ? (
        <>
          <PhoneDayStrip dates={days.map((d) => d.date)} today={today} picked={picked} items={items} onPick={setPicked} />
          <GlassCard ref={ref} aria-label="Satnica dana" className="week-card phone-week" style={{ '--week-columns': 'minmax(0, 1fr)' } as CSSProperties}>
            <h2 className="text-[18px]"><Link to={`/dan/${day.date}`} className="flex min-h-12 items-center gap-1 px-2.5">{formatDay(day.date)}<Icon name="right" className="size-[17px] text-accent" /></Link></h2>
            {(holiday || allDay.length > 0) && (
              <div className="border-y border-hair px-2.5">
                {holiday && <p className="py-2.5 text-[15px] font-semibold text-[var(--holiday)]">{holiday.fullName ?? holiday.name}</p>}
                <DayItems items={allDay} categories={byId} onOpen={open} />
              </div>
            )}
            {!items.has(day.date) && <p className="px-2.5 pb-2.5 text-[15px] text-muted">Dodirni prazno mjesto u satnici za novi događaj.</p>}
            <TimeGrid
              key={day.date}
              dates={[day.date]}
              today={today}
              slots={[slots[picked]]}
              columns={[{ weight: 1, width: columns.reduce((sum, c) => sum + c.width, 0) }]}
              compact={false}
              categories={byId}
              onOpen={open}
              onCreate={(_, minutes) => create(picked, minutes)}
              onMove={move}
            />
            <WeekRows days={[day]} today={today} medications={records.medications.length > 0} />
          </GlassCard>
        </>
      ) : <GlassCard
        ref={ref}
        aria-label="Satnica tjedna"
        className="week-card"
        style={{ '--week-columns': columns.map((c) => `minmax(0, ${c.weight}fr)`).join(' ') } as CSSProperties}
      >
        <DayHeads dates={days.map((d) => d.date)} today={today} />
        <AllDayRow days={days} items={items} categories={byId} empty={empty} onOpen={open} />
        <TimeGrid
          dates={days.map((d) => d.date)}
          today={today}
          slots={slots}
          columns={columns}
          compact={compact}
          categories={byId}
          onOpen={open}
          onCreate={create}
          onMove={move}
        />
        <WeekRows days={days} today={today} medications={records.medications.length > 0} />
      </GlassCard>}
      <WeekSummary days={days} today={today} />
      <Legend items={items}>
        <span className="flex items-center gap-1.5">
          <svg width="22" height="4" aria-hidden="true"><path d="M0 2H22" className="week-goal" /></svg>Dnevni cilj
        </span>
      </Legend>

      <ItemDialog
        target={target}
        categories={categories}
        today={today}
        taskMessage={(task) => (task.date && startOfWeek(task.date) === monday ? undefined : movedMessage(task, today))}
        onClose={() => setTarget(undefined)}
      />
      <MoveDialog move={moving} today={today} onClose={() => setMoving(undefined)} />
    </>
  )
}

const movedTo = (date: DateStr, time: string) => `Premješteno: ${formatDay(date).toLowerCase()} u ${time}`
