import { useRef, useState, useSyncExternalStore } from 'react'
import type { DayData } from '../../data/day'
import { addTask, updateTask } from '../../data/tasks'
import type { Task } from '../../data/types'
import { today as currentDay } from '../../domain/dates'
import type { Occurrence } from '../../domain/recurrence'
import { isOverdue, isShownOn, movedMessage, orderEntries } from '../../domain/tasks'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'
import { useHeldDone } from '../../ui/useHeldDone'
import { EventDialog, type EventTarget } from '../events/EventDialog'
import { CategoryGroup, EMPTY_DRAFT, type Draft } from './CategoryGroup'
import { assignColumns, type Columns } from './columns'
import { NewTaskDialog } from './NewTaskDialog'
import { removeTask } from './removeTask'
import { TaskDialog } from './TaskDialog'
import { TripCard } from './TripCard'
import { WorkoutForm } from './Workouts'

const wide = matchMedia('(min-width: 1700px)')

const subscribeWide = (onChange: () => void) => {
  wide.addEventListener('change', onChange)
  return () => wide.removeEventListener('change', onChange)
}

type Props = Pick<DayData, 'date' | 'today' | 'categories' | 'tasks' | 'events' | 'trips' | 'trained'>

export function TaskBoard({ date, today, categories, tasks, events, trips, trained }: Props) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [editing, setEditing] = useState<Task>()
  const [adding, setAdding] = useState(false)
  const [target, setTarget] = useState<EventTarget>()
  const [training, setTraining] = useState<Occurrence>()

  const { isDone, hold } = useHeldDone()

  const groups = categories.map((category) => {
    const own = tasks.filter((t) => t.categoryId === category.id)
    return {
      category,
      tasks: own,
      entries: orderEntries(own, events.filter((o) => o.event.categoryId === category.id), date, isDone),
    }
  })
  // Ispražnjena kategorija nestaje, osim ako se u njoj upravo nešto piše.
  const visible = groups.filter((g) => g.entries.length > 0 || !!drafts[g.category.id]?.title.trim())

  // Kategorija koja je sama na danu zauzima cijelu širinu.
  const count = Math.min(useSyncExternalStore(subscribeWide, () => (wide.matches ? 3 : 2)), visible.length)
  const columns = useRef<Columns>({})
  columns.current = assignColumns(
    visible.map((g) => ({ id: g.category.id, size: 1.4 + g.entries.length })),
    count,
    columns.current,
  )

  /** Otvara brzi unos. Ostali otvoreni unosi ostaju samo ako u njima nešto piše. */
  const setDraft = (id: string, draft: Draft | undefined) =>
    setDrafts((current) => {
      const next = Object.fromEntries(Object.entries(current).filter(([key, d]) => key !== id && d.title.trim()))
      return draft ? { ...next, [id]: draft } : next
    })

  // Prazan brzi unos ne čeka u skrivenoj kategoriji, da se kasnije sam ne otvori.
  const hidden = groups.find((g) => drafts[g.category.id] && !visible.includes(g))
  if (hidden) setDraft(hidden.category.id, undefined)

  async function add(categoryId: string, draft: Draft) {
    setDraft(categoryId, EMPTY_DRAFT)
    const { title, time } = draft
    if (!(await saved(addTask({ title, categoryId, date, time: time || undefined })))) setDraft(categoryId, draft)
  }

  function toggle(task: Task) {
    hold(task)
    void change(task, { doneDate: task.doneDate ? undefined : currentDay() })
  }

  async function change(task: Task, changes: Partial<Task>) {
    const ok = await saved(updateTask(task.id, changes))
    const next = { ...task, ...changes }
    if (ok && !isShownOn(next, date, today)) showToast(movedMessage(next, today))
    return ok
  }

  const done = tasks.filter((t) => t.doneDate).length
  const overdue = tasks.filter((t) => isOverdue(t, today)).length
  const summary = tasks.length
    ? `${done} od ${tasks.length} gotovo${overdue ? `, zaostalo: ${overdue}` : ''}`
    : events.length || trips.length ? '' : 'Nemaš obaveza'

  return (
    <GlassCard aria-labelledby="obaveze" className="flex flex-col gap-3 p-4 landscape:min-[1300px]:p-5">
      <div className="flex items-center justify-between gap-x-3.5 pl-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3.5">
          <h2 id="obaveze" className="text-[23px]">Obaveze</h2>
          <p role="status" className="text-[15px] text-muted">{summary}</p>
        </div>
        <div className="flex flex-none gap-2">
          <Button aria-label="Dodaj obavezu" className={chip} onClick={() => setAdding(true)}>
            <Icon name="plus" className="size-[18px] text-accent" />Obaveza
          </Button>
          <Button aria-label="Dodaj događaj" className={chip} onClick={() => setTarget({ date, categoryId: categories[0].id })}>
            <Icon name="plus" className="size-[18px] text-accent" />Događaj
          </Button>
        </div>
      </div>

      {trips.map((trip) => <TripCard key={trip.wishId} trip={trip} />)}

      <div className="flex items-start gap-3 empty:hidden">
        {Array.from({ length: count }, (_, column) => (
          <div key={column} className="grid min-w-0 flex-1 grid-cols-1 gap-3">
            {visible.filter((g) => columns.current[g.category.id] === column).map((g) => (
              <CategoryGroup
                key={g.category.id}
                {...g}
                today={today}
                trained={trained}
                draft={drafts[g.category.id]}
                onDraft={(draft) => setDraft(g.category.id, draft)}
                onAdd={(draft) => add(g.category.id, draft)}
                onToggle={toggle}
                onEdit={setEditing}
                onEditEvent={setTarget}
                onTrain={setTraining}
              />
            ))}
          </div>
        ))}
      </div>

      <TaskDialog
        task={editing}
        categories={categories}
        onClose={() => setEditing(undefined)}
        onSave={(changes) => change(editing!, changes)}
        onDelete={removeTask}
      />
      <EventDialog target={target} categories={categories} today={today} onClose={() => setTarget(undefined)} />
      <Dialog open={!!training} title="Odrađeno" onClose={() => setTraining(undefined)}>
        {training && <WorkoutForm date={training.start} plan={training} onClose={() => setTraining(undefined)} />}
      </Dialog>
      <NewTaskDialog open={adding} categories={categories} onClose={() => setAdding(false)} onSave={(task) => saved(addTask({ ...task, date }))} />
    </GlassCard>
  )
}

const chip = 'grid-flow-col gap-[7px] pr-3.5 pl-[11px] text-[15px] !font-medium'
