import { useRef, useState, useSyncExternalStore } from 'react'
import type { DayData } from '../../data/day'
import { addTask, updateTask } from '../../data/tasks'
import type { Task } from '../../data/types'
import { today as currentDay } from '../../domain/dates'
import { isOverdue, isShownOn, movedMessage } from '../../domain/tasks'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { categoryIconName, Icon } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'
import { CategoryDialog } from './CategoryDialog'
import { CategoryGroup } from './CategoryGroup'
import { assignColumns, type Columns } from './columns'
import { TaskDialog } from './TaskDialog'

const wide = matchMedia('(min-width: 1700px)')
const subscribeWide = (onChange: () => void) => {
  wide.addEventListener('change', onChange)
  return () => wide.removeEventListener('change', onChange)
}

export function TaskBoard({ date, today, categories, tasks, events }: Pick<DayData, 'date' | 'today' | 'categories' | 'tasks' | 'events'>) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<Task>()
  const [creating, setCreating] = useState(false)

  // Na praznom danu sve su kategorije pune kartice i ostaju takve do odlaska s dana,
  // da se ekran ne presloži nakon prve upisane obaveze.
  const empty = !tasks.length && !events.length
  const [roomy, setRoomy] = useState(empty)
  if (empty && !roomy) setRoomy(true)

  const groups = categories.map((category) => ({
    category,
    tasks: tasks.filter((t) => t.categoryId === category.id),
    events: events.filter((e) => e.categoryId === category.id),
  }))
  const isUsed = (g: (typeof groups)[number]) =>
    roomy || g.tasks.length > 0 || g.events.length > 0 || drafts[g.category.id] !== undefined
  const visible = groups.filter(isUsed)

  const count = useSyncExternalStore(subscribeWide, () => (wide.matches ? 3 : 2))
  const columns = useRef<Columns>({})
  columns.current = assignColumns(
    visible.map((g) => ({ id: g.category.id, size: 1.4 + g.tasks.length + g.events.length })),
    count,
    columns.current,
  )

  /** Otvara brzi unos. Ostali otvoreni unosi ostaju samo ako u njima nešto piše. */
  const setDraft = (id: string, text: string | undefined) =>
    setDrafts((current) => {
      const next = Object.fromEntries(Object.entries(current).filter(([key, t]) => key !== id && t.trim()))
      return text === undefined ? next : { ...next, [id]: text }
    })

  async function add(categoryId: string, title: string) {
    setDraft(categoryId, '')
    if (!(await saved(addTask({ title, categoryId, date })))) setDraft(categoryId, title)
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
    : 'Odaberi kategoriju i upiši prvu obavezu'

  return (
    <GlassCard aria-labelledby="obaveze" className="flex flex-col gap-3 p-4 [grid-area:tasks] landscape:min-[1300px]:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3.5 px-1 py-0.5">
        <h2 id="obaveze" className="text-[23px]">Obaveze</h2>
        <p role="status" className="text-[15px] text-muted">{summary}</p>
      </div>

      <div className="flex items-start gap-3">
        {Array.from({ length: count }, (_, column) => (
          <div key={column} className="grid min-w-0 flex-1 gap-3">
            {visible.filter((g) => columns.current[g.category.id] === column).map((g) => (
              <CategoryGroup
                key={g.category.id}
                {...g}
                today={today}
                draft={drafts[g.category.id]}
                onDraft={(text) => setDraft(g.category.id, text)}
                onAdd={(title) => add(g.category.id, title)}
                onToggle={(t) => change(t, { doneDate: t.doneDate ? undefined : currentDay() })}
                onEdit={setEditing}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="mt-auto flex flex-wrap gap-2">
        {groups.filter((g) => !isUsed(g)).map(({ category }) => (
          <Button
            key={category.id}
            data-add={category.id}
            aria-label={`Dodaj u ${category.name}`}
            className={chip}
            onClick={() => setDraft(category.id, '')}
          >
            <Icon name={categoryIconName(category.icon)} className="size-[18px] text-accent" />{category.name}
          </Button>
        ))}
        <Button className={chip} onClick={() => setCreating(true)}>
          <Icon name="plus" className="size-[18px] text-accent" />Nova kategorija
        </Button>
      </div>

      <TaskDialog
        task={editing}
        categories={categories}
        onClose={() => setEditing(undefined)}
        onSave={(changes) => change(editing!, changes)}
      />
      <CategoryDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => setDraft(id, '')} />
    </GlassCard>
  )
}

const chip = 'grid-flow-col gap-[7px] pr-3.5 pl-[11px] text-[15px] !font-medium'
