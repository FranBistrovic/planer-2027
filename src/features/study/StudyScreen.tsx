import { useState } from 'react'
import { useAgenda, type Agenda } from '../../data/events'
import { addTask, updateTask, type TaskFields } from '../../data/tasks'
import type { Shade, Task } from '../../data/types'
import { addDays, formatDay, formatShort, weekdayShort, type DateStr } from '../../domain/dates'
import { frequencyName } from '../../domain/events'
import { studyGroups, type StudyItem } from '../../domain/study'
import { Button } from '../../ui/Button'
import { Checkmark } from '../../ui/Checkmark'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { saved } from '../../ui/toast'
import { useHeldDone } from '../../ui/useHeldDone'
import { useToday } from '../../ui/useToday'
import { removeTask } from '../day/removeTask'
import { TaskDialog } from '../day/TaskDialog'
import { EventDialog, type EventTarget } from '../events/EventDialog'

export function StudyScreen() {
  const agenda = useAgenda()
  const today = useToday()
  return agenda ? <Study today={today} {...agenda} /> : <h1 className="px-1.5 py-1 text-[31px] tracking-[-.022em]">Faks</h1>
}

/** Koliko gotovih stavki stoji prije "Prikaži sve". */
const DONE_SHOWN = 5

/** Obaveze i događaji kategorije Faks. Ekran nema vlastitih podataka: sve su to isti zapisi kao na Početnoj. */
function Study({ today, categories, events, tasks }: Agenda & { today: DateStr }) {
  const [editing, setEditing] = useState<Task | TaskFields>()
  const [target, setTarget] = useState<EventTarget>()
  const [allDone, setAllDone] = useState(false)
  const { isDone, hold } = useHeldDone()

  // Oznaku uvijek ima točno jedna kategorija; prva je samo zamjena ako je podatak neispravan.
  const study = categories.find((c) => c.isStudy) ?? categories[0]
  const own = <T extends { categoryId: string }>(all: T[]) => all.filter((x) => x.categoryId === study.id)
  const { late, week, later, done } = studyGroups(own(tasks), own(events), today, isDone)
  const empty = !(late.length + week.length + later.length + done.length)

  const rows = (items: StudyItem[]) => (
    <ul>
      {items.map((item) => (
        <StudyRow
          key={item.key}
          item={item}
          today={today}
          shade={study.shade}
          onToggle={(task) => { hold(task); void saved(updateTask(task.id, { doneDate: task.doneDate ? undefined : today })) }}
          onEdit={setEditing}
          onEditEvent={setTarget}
        />
      ))}
    </ul>
  )
  const buttons = (
    <div className="flex flex-none gap-2">
      <Button className={add} aria-label="Dodaj događaj" onClick={() => setTarget({ date: today, categoryId: study.id })}>
        <Icon name="plus" className="size-[18px] text-accent" />Događaj
      </Button>
      <Button variant="primary" className={add} aria-label="Dodaj obavezu" onClick={() => setEditing({ title: '', categoryId: study.id, date: today })}>
        <Icon name="plus" className="size-[18px]" />Obaveza
      </Button>
    </div>
  )

  return (
    <>
      <header className="flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <div>
          <h1 className="text-[31px] tracking-[-.022em]">Faks</h1>
          {!empty && <p className="mt-0.5 text-[15px] text-muted">{formatDay(today)}</p>}
        </div>
        {!empty && buttons}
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
          {buttons}
        </GlassCard>
      ) : (
        <div className="grid items-start gap-3.5 landscape:grid-cols-2">
          <div className="grid min-w-0 gap-3.5">
            {late.length > 0 && <Group title="Zaostalo" count={late.length}>{rows(late)}</Group>}
            <Group title="Ovaj tjedan" count={week.length}>
              {week.length ? rows(week) : <p className={none}>Do nedjelje nema ničega za faks.</p>}
            </Group>
          </div>
          <div className="grid min-w-0 gap-3.5">
            <Group title="Kasnije" count={later.length}>
              {later.length ? rows(later) : <p className={none}>Još nema ničega za sljedeće tjedne.</p>}
            </Group>
            {done.length > 0 && (
              <Group title="Gotovo" count={done.length}>
                {rows(allDone ? done : done.slice(0, DONE_SHOWN))}
                {done.length > DONE_SHOWN && (
                  <Button className="mx-1.5 mt-2 mb-1 px-3.5 text-[15px]" onClick={() => setAllDone(!allDone)}>
                    {allDone ? 'Prikaži manje' : `Prikaži sve (${done.length})`}
                  </Button>
                )}
              </Group>
            )}
          </div>
        </div>
      )}

      <TaskDialog
        task={editing}
        categories={categories}
        onClose={() => setEditing(undefined)}
        onSave={(fields) => saved(editing && 'id' in editing ? updateTask(editing.id, fields) : addTask(fields))}
        onDelete={removeTask}
      />
      <EventDialog target={target} categories={categories} today={today} onClose={() => setTarget(undefined)} />
    </>
  )
}

const add = 'grid-flow-col gap-[7px] pr-3.5 pl-[11px] text-[15px]'
const none = 'px-1.5 pt-1.5 pb-2 text-muted'

function Group({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="glass-still px-3 pt-3 pb-2.5">
      <div className="flex items-center justify-between px-1.5 pt-0.5 pb-1.5">
        <h2 className="flex items-center gap-2 text-[19px]">
          {title === 'Zaostalo' && <Icon name="clock" className="size-[19px] text-muted" />}{title}
        </h2>
        {count > 0 && <span className="text-[15px] text-muted tabular-nums">{count}</span>}
      </div>
      {children}
    </section>
  )
}

function dateLabel(date: DateStr | undefined, today: DateStr) {
  if (!date) return 'Bez datuma'
  if (date === today) return 'Danas'
  if (date === addDays(today, 1)) return 'Sutra'
  return `${weekdayShort(date)}, ${formatShort(date, today)}`
}

interface RowProps {
  item: StudyItem
  today: DateStr
  shade: Shade
  onToggle: (task: Task) => void
  onEdit: (task: Task) => void
  onEditEvent: (target: EventTarget) => void
}

function StudyRow({ item: { date, task, occurrence }, today, shade, onToggle, onEdit, onEditEvent }: RowProps) {
  const when = dateLabel(date, today)
  const { title, note } = task ?? occurrence.event
  const done = !!task?.doneDate
  const event = occurrence?.event
  const time = event ? (event.startTime ? [event.startTime, event.endTime].filter(Boolean).join('–') : 'cijeli dan') : task!.time
  const details = event
    ? [occurrence.end > occurrence.start && `do ${formatShort(occurrence.end, today)}`, event.recurrence && `ponavlja se ${frequencyName(event)}`, note].filter(Boolean).join(', ')
    : note
  return (
    <li className="flex items-center border-t border-hair">
      {task ? <Checkmark checked={done} label={`Gotovo: ${title}`} onChange={() => onToggle(task)} /> : (
        <span className="grid w-11 flex-none place-items-center">
          <span className="h-[26px] w-[3px] rounded-full" style={{ background: `var(--n${shade})` }} />
        </span>
      )}
      <button
        type="button"
        aria-label={[`${task ? 'Uredi' : 'Uredi događaj'}: ${title}`, when, time].filter(Boolean).join(', ')}
        onClick={() => (task ? onEdit(task) : onEditEvent({ event: occurrence!.event, start: occurrence!.start }))}
        className="flex min-h-[54px] min-w-0 flex-1 items-center gap-3 rounded-button px-1 py-1.5 text-left leading-tight active:bg-active"
      >
        <span className={`w-[92px] flex-none text-[15px] font-semibold tabular-nums ${done ? 'text-muted' : ''}`}>
          {when}
          {time && <span className="mt-px block text-[13.5px] font-medium tracking-[-.01em] whitespace-nowrap text-muted">{time}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block wrap-anywhere ${done ? 'text-muted line-through decoration-1' : event ? 'font-medium' : ''}`}>{title}</span>
          {details && <span className="mt-px line-clamp-2 text-[13.5px] wrap-anywhere text-muted">{details}</span>}
        </span>
      </button>
    </li>
  )
}
