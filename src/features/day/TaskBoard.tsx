import { useRef, useState, useSyncExternalStore } from 'react'
import type { DayData } from '../../data/day'
import { addTask, updateTask } from '../../data/tasks'
import type { Task } from '../../data/types'
import { today as currentDay } from '../../domain/dates'
import { dealLook, dueText } from '../../domain/deals'
import { formatMoney } from '../../domain/money'
import type { Occurrence } from '../../domain/recurrence'
import { isOverdue, isShownOn, movedMessage, orderEntries } from '../../domain/tasks'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'
import { useHeldDone } from '../../ui/useHeldDone'
import { ItemDialog, type ItemTarget } from '../events/ItemDialog'
import { CategoryGroup, EMPTY_DRAFT, type Draft } from './CategoryGroup'
import { assignColumns, type Columns } from './columns'
import { DueCard } from './DueCard'
import { TripCard } from './TripCard'
import { WorkoutForm } from './Workouts'
import { usePhone } from '../../ui/usePhone'

const wide = matchMedia('(min-width: 1700px)')

const subscribeWide = (onChange: () => void) => {
  wide.addEventListener('change', onChange)
  return () => wide.removeEventListener('change', onChange)
}

type Props = Pick<DayData, 'date' | 'today' | 'categories' | 'tasks' | 'events' | 'trips' | 'deals' | 'debts' | 'trained'>

export function TaskBoard({ date, today, categories, tasks, events, trips, deals, debts, trained }: Props) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [target, setTarget] = useState<ItemTarget>()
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
  const count = Math.min(useSyncExternalStore(subscribeWide, () => (wide.matches ? 3 : 2)), usePhone() ? 1 : visible.length)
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
    const doneDate = task.doneDate ? undefined : currentDay()
    const message = hiddenMessage({ ...task, doneDate })
    void saved(updateTask(task.id, { doneDate })).then((ok) => { if (ok && message) showToast(message) })
  }

  /** Obaveza koja se više ne vidi na prikazanom danu. */
  const hiddenMessage = (task: Pick<Task, 'date' | 'doneDate'>) => (isShownOn(task, date, today) ? undefined : movedMessage(task, today))

  const done = tasks.filter((t) => t.doneDate).length
  const overdue = tasks.filter((t) => isOverdue(t, today)).length
  const summary = tasks.length
    ? `${done} od ${tasks.length} gotovo${overdue ? `, zaostalo: ${overdue}` : ''}`
    : events.length || trips.length || deals.length || debts.length ? '' : 'Nemaš obaveza'

  return (
    <GlassCard aria-labelledby="obaveze" className="flex flex-col gap-3 p-4 landscape:min-[1300px]:p-5">
      <div className="board-head flex items-center justify-between gap-x-3.5 pl-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3.5">
          <h2 id="obaveze" className="text-[23px]">Obaveze</h2>
          <p role="status" className="text-[15px] text-muted">{summary}</p>
        </div>
        <div className="flex flex-none gap-2">
          <Button aria-label="Dodaj obavezu" className={chip} onClick={() => setTarget({ create: 'task', brief: true, date, categoryId: categories[0].id })}>
            <Icon name="plus" className="size-[18px] text-accent" />Obaveza
          </Button>
          <Button aria-label="Dodaj događaj" className={chip} onClick={() => setTarget({ create: 'event', date, categoryId: categories[0].id })}>
            <Icon name="plus" className="size-[18px] text-accent" />Događaj
          </Button>
        </div>
      </div>

      {trips.map((trip) => <TripCard key={trip.wishId} trip={trip} />)}
      {deals.map(({ id, kind, title, person }) => {
        const { name, icon, shade } = dealLook(kind)
        return <DueCard key={id} to={`/zelje?dogovor=${id}`} icon={icon} shade={shade} title={title} detail={['Dogovor', name, person, dueText(date, today)].filter(Boolean).join(' · ')} />
      })}
      {debts.map(({ id, direction, person, left, note }) => (
        <DueCard
          key={id} to={`/novac?dug=${id}`} icon="wallet" shade={3} title={`${direction === 'owe' ? 'Dugujem' : 'Duguje mi'}: ${person}`}
          detail={[formatMoney(left), dueText(date, today), note].filter(Boolean).join(' · ')}
        />
      ))}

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
                onEdit={(task) => setTarget({ task })}
                onEditEvent={setTarget}
                onTrain={setTraining}
              />
            ))}
          </div>
        ))}
      </div>

      <ItemDialog target={target} categories={categories} today={today} taskMessage={hiddenMessage} onClose={() => setTarget(undefined)} />
      <Dialog open={!!training} title="Odrađeno" onClose={() => setTraining(undefined)}>
        {training && <WorkoutForm date={training.start} plan={training} onClose={() => setTraining(undefined)} />}
      </Dialog>
    </GlassCard>
  )
}

const chip = 'grid-flow-col gap-[7px] pr-3.5 pl-[11px] text-[15px] !font-medium'
