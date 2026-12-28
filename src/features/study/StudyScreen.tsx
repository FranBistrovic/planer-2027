import { useState, type ReactNode } from 'react'
import { useAgenda, type Agenda } from '../../data/events'
import { updateTask } from '../../data/tasks'
import type { Task } from '../../data/types'
import { addDays, formatDay, formatShort, weekdayShort, type DateStr } from '../../domain/dates'
import { occurrenceKey, type Occurrence } from '../../domain/recurrence'
import { studyKindName, studyTasks, upcomingOnce } from '../../domain/study'
import { Button } from '../../ui/Button'
import { Checkmark } from '../../ui/Checkmark'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { saved } from '../../ui/toast'
import { useHeldDone } from '../../ui/useHeldDone'
import { useToday } from '../../ui/useToday'
import { ItemDialog, type ItemTarget } from '../events/ItemDialog'
import { eventTime, Schedule } from './Schedule'

export function StudyScreen() {
  const agenda = useAgenda()
  const today = useToday()
  return agenda ? <Study today={today} {...agenda} /> : <h1 className="px-1.5 py-1 text-[31px] tracking-[-.022em]">Faks</h1>
}

/** Koliko stavki stoji prije "Prikaži sve". */
const TASKS_SHOWN = 6
const EXAMS_SHOWN = 3

/** Obaveze i događaji kategorije Faks. Ekran nema vlastitih podataka: sve su to isti zapisi kao na Početnoj. */
function Study({ today, categories, events, tasks }: Agenda & { today: DateStr }) {
  const [target, setTarget] = useState<ItemTarget>()
  // Bez izbora vrijedi današnji dan, i nakon ponoći.
  const [chosen, setChosen] = useState<DateStr>()
  const [showDone, setShowDone] = useState(false)
  const { isDone, hold } = useHeldDone()
  const day = chosen ?? today

  // Oznaku uvijek ima točno jedna kategorija; prva je samo zamjena ako je podatak neispravan.
  const study = categories.find((c) => c.isStudy) ?? categories[0]
  const own = <T extends { categoryId: string }>(all: T[]) => all.filter((x) => x.categoryId === study.id)
  const [ownTasks, ownEvents] = [own(tasks), own(events)]
  const { open, done } = studyTasks(ownTasks, today, isDone)
  const exams = upcomingOnce(ownEvents, today)
  const empty = !ownTasks.length && !ownEvents.length
  const editEvent = ({ event, start }: Occurrence) => setTarget({ event, start })

  const taskRow = (task: Task) => (
    <TaskRow
      key={task.id}
      task={task}
      today={today}
      onToggle={() => { hold(task); void saved(updateTask(task.id, { doneDate: task.doneDate ? undefined : today })) }}
      onEdit={() => setTarget({ task })}
    />
  )
  const addButton = (
    <Button variant="primary" className={add} onClick={() => setTarget({ create: 'task', studyKind: 'lecture', date: day, categoryId: study.id })}>
      <Icon name="plus" className="size-[18px]" />Dodaj
    </Button>
  )

  return (
    <>
      <header className="flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <div>
          <h1 className="text-[31px] tracking-[-.022em]">Faks</h1>
          {!empty && <p className="mt-0.5 text-[15px] text-muted">{formatDay(today)}</p>}
        </div>
        {!empty && addButton}
      </header>

      {empty ? (
        <GlassCard className="grid flex-1 content-center justify-items-center gap-3 px-6 py-10 text-center">
          <span
            className="grid size-[72px] place-items-center rounded-card shadow-hairline"
            style={{ background: `var(--n${study.shade})`, color: `var(--g${study.shade})` }}
          >
            <Icon name="cap" className="size-[38px]" />
          </span>
          <h2 className="text-[23px]">Sve za faks na jednom mjestu</h2>
          <p className="mb-1.5 max-w-[430px] text-muted">
            Ovdje se sami pojavljuju predavanja, rokovi i obaveze iz kategorije {study.name}, i oni upisani na Početnoj ili u Kalendaru.
          </p>
          {addButton}
        </GlassCard>
      ) : (
        <div className="study">
          <Schedule
            day={day}
            today={today}
            events={ownEvents}
            category={study}
            onDay={(date) => setChosen(date === today ? undefined : date)}
            onEdit={editEvent}
          />
          <Group title="Obaveze" area="tasks" items={open} shown={TASKS_SHOWN} none="Sve je riješeno.">{taskRow}</Group>
          <Group title="Ispiti i rokovi" area="exams" items={exams} shown={EXAMS_SHOWN} none="Nema nadolazećih ispita ni rokova.">
            {(exam) => <ExamRow key={occurrenceKey(exam)} exam={exam} today={today} onEdit={() => editEvent(exam)} />}
          </Group>
          {done.length > 0 && (
            <section aria-label="Gotovo" className="glass-still px-3 py-1 [grid-area:done]">
              <h2 className="text-[19px]">
                <button
                  type="button"
                  aria-expanded={showDone}
                  onClick={() => setShowDone(!showDone)}
                  className="flex min-h-[46px] w-full items-center gap-2 rounded-button px-1.5 text-left active:bg-active"
                >
                  Gotovo
                  <span className="ml-auto text-[15px] font-[450] text-muted tabular-nums">{done.length}</span>
                  <Icon name="right" className={`size-5 text-accent ${showDone ? '-rotate-90' : 'rotate-90'}`} />
                </button>
              </h2>
              {showDone && <ul>{done.map(taskRow)}</ul>}
            </section>
          )}
        </div>
      )}

      <ItemDialog inStudy target={target} categories={categories} today={today} onClose={() => setTarget(undefined)} />
    </>
  )
}

const add = 'flex-none grid-flow-col gap-[7px] pr-3.5 pl-[11px] text-[15px]'
const row = 'flex min-h-[46px] min-w-0 flex-1 items-center gap-3 rounded-button px-1.5 py-[3px] text-left leading-tight active:bg-active'
const small = 'block truncate text-[13.5px] text-muted'

interface GroupProps<T> {
  title: string
  area: string
  items: T[]
  /** Koliko ih stoji prije "Prikaži sve". */
  shown: number
  none: string
  children: (item: T) => ReactNode
}

function Group<T>({ title, area, items, shown, none, children }: GroupProps<T>) {
  const [all, setAll] = useState(false)
  return (
    <section aria-label={title} className="glass-still min-w-0 px-3 pt-2 pb-2.5" style={{ gridArea: area }}>
      <div className="flex min-h-9 items-center justify-between px-1.5">
        <h2 className="text-[19px]">{title}</h2>
        {items.length > 0 && <span className="text-[15px] text-muted tabular-nums">{items.length}</span>}
      </div>
      {items.length ? <ul>{(all ? items : items.slice(0, shown)).map(children)}</ul> : <p className="border-t border-hair px-1.5 pt-2.5 pb-2 text-muted">{none}</p>}
      {items.length > shown && (
        <Button className="mx-1.5 mt-1.5 px-3.5 text-[15px]" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Prikaži manje' : `Prikaži sve (${items.length})`}
        </Button>
      )}
    </section>
  )
}

function dateLabel(date: DateStr | undefined, today: DateStr) {
  if (!date) return 'Bez datuma'
  if (date === today) return 'Danas'
  if (date === addDays(today, 1)) return 'Sutra'
  return `${weekdayShort(date)}, ${formatShort(date, today)}`
}

function TaskRow({ task, today, onToggle, onEdit }: { task: Task; today: DateStr; onToggle: () => void; onEdit: () => void }) {
  const { title, note, date, time } = task
  const done = !!task.doneDate
  const late = !done && !!date && date < today
  const when = [dateLabel(date, today), time].filter(Boolean).join(', ')
  return (
    <li className="flex items-center border-t border-hair">
      <Checkmark checked={done} label={`Gotovo: ${title}`} onChange={onToggle} />
      <button type="button" aria-label={`Uredi: ${title}, ${when}${late ? ', zaostalo' : ''}`} onClick={onEdit} className={`${row} !pl-0.5`}>
        <span className="min-w-0 flex-1">
          <span className={`block font-medium wrap-anywhere ${done ? 'text-muted line-through decoration-1' : ''}`}>{title}</span>
          <span className={`${small} tabular-nums`}>
            {late && <span className="mr-1.5 inline-block rounded-[6px] bg-active px-1.5 font-semibold text-ink">Zaostalo</span>}
            {[when, note].filter(Boolean).join(' · ')}
          </span>
        </span>
      </button>
    </li>
  )
}

function ExamRow({ exam, today, onEdit }: { exam: Occurrence; today: DateStr; onEdit: () => void }) {
  const { event, start, end } = exam
  const time = eventTime(event)
  // Godina stoji uz dan, da datum ostane kratak.
  const year = start.slice(0, 4) === today.slice(0, 4) ? '' : ` ${start.slice(0, 4)}.`
  const kind = studyKindName(event.studyKind)
  const details = [kind, end > start && `do ${formatShort(end, start)}`, time, event.note].filter(Boolean).join(' · ')
  return (
    <li className="flex border-t border-hair">
      <button type="button" aria-label={`Uredi događaj: ${event.title}, ${[dateLabel(start, today), time, kind].filter(Boolean).join(', ')}`} onClick={onEdit} className={`${row} tabular-nums`}>
        <span className="min-w-[54px] flex-none text-[15px] font-semibold whitespace-nowrap">
          {formatShort(start, start)}
          <span className="block text-[13.5px] font-[450] text-muted">{weekdayShort(start).toLowerCase()}{year}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium wrap-anywhere">{event.title}</span>
          <span className={small}>{details}</span>
        </span>
      </button>
    </li>
  )
}
