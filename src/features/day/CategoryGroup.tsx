import { useRef } from 'react'
import type { Category, PlannerEvent, Task } from '../../data/types'
import { formatShort, type DateStr } from '../../domain/dates'
import { isOverdue } from '../../domain/tasks'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { Checkmark } from '../../ui/Checkmark'
import { Icon } from '../../ui/icons'

interface Props {
  category: Category
  tasks: Task[]
  events: PlannerEvent[]
  today: DateStr
  /** Tekst brzog unosa; `undefined` dok unos nije otvoren. */
  draft: string | undefined
  onDraft: (text: string | undefined) => void
  onAdd: (title: string) => void
  onToggle: (task: Task) => void
  onEdit: (task: Task) => void
}

const card = 'rounded-group bg-fill shadow-hairline'

export function CategoryGroup({ category, tasks, events, today, draft, onDraft, onAdd, onToggle, onEdit }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const open = tasks.filter((t) => !t.doneDate).length
  const addLabel = `Dodaj u ${category.name}`

  // Prazna kategorija je cijela poziv na unos.
  if (draft === undefined && !tasks.length && !events.length) {
    return (
      <button
        type="button"
        data-add={category.id}
        aria-label={addLabel}
        onClick={() => onDraft('')}
        className={`${card} flex min-h-[64px] w-full items-center gap-2.5 py-2 pr-[19px] pl-3.5 text-left active:bg-active`}
      >
        <CategoryIcon icon={category.icon} shade={category.shade} />
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block text-[17px] font-semibold wrap-anywhere">{category.name}</b>
          <span className="text-[14px] text-muted">Dodaj obavezu</span>
        </span>
        <Icon name="plus" className="size-[22px] text-accent" />
      </button>
    )
  }

  const close = () => {
    onDraft(undefined)
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-add="${category.id}"]`)?.focus())
  }

  return (
    <section aria-label={category.name} className={`${card} p-2`}>
      <div className="flex items-center gap-2.5 pb-1 pl-1.5">
        <CategoryIcon icon={category.icon} shade={category.shade} />
        <h3 className="min-w-0 text-[17px] wrap-anywhere">{category.name}</h3>
        <span className="ml-auto text-[14px] whitespace-nowrap text-muted">
          {open ? `${open} otvoreno` : tasks.length ? 'sve gotovo' : ''}
        </span>
        <button
          type="button"
          data-add={category.id}
          aria-label={addLabel}
          onClick={() => (draft === undefined ? onDraft('') : input.current?.focus())}
          className="grid size-11 flex-none place-items-center rounded-button text-accent active:bg-active"
        >
          <Icon name="plus" />
        </button>
      </div>

      {events.map((e) => (
        <div key={e.id} className="mb-0.5 flex min-h-[46px] items-center gap-2.5 border-b border-hair py-1 pl-[9px] leading-tight">
          <span className="h-[26px] w-[3px] flex-none rounded-full" style={{ background: `var(--n${category.shade})` }} />
          <span className="min-w-11 text-[15px] font-semibold tabular-nums">{e.startTime ?? 'Cijeli dan'}</span>
          <span className="min-w-0 font-medium wrap-anywhere">{e.title}</span>
        </div>
      ))}

      <ul>
        {tasks.map((t) => {
          const overdue = isOverdue(t, today)
          return (
            <li key={t.id} className="flex items-stretch">
              <Checkmark checked={!!t.doneDate} label={`Gotovo: ${t.title}`} onChange={() => onToggle(t)} />
              <button
                type="button"
                aria-label={`Uredi: ${t.title}${overdue ? ', zaostalo' : ''}`}
                onClick={() => onEdit(t)}
                className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-button p-1 text-left leading-tight active:bg-active"
              >
                <span className={`wrap-anywhere ${t.doneDate ? 'text-muted line-through decoration-1' : ''}`}>{t.title}</span>
                {overdue && (
                  <span className="mt-px flex items-center gap-1 text-[13.5px] text-muted">
                    <Icon name="clock" className="size-3.5" />Zaostalo od {formatShort(t.date!, today)}
                  </span>
                )}
                {!t.date && !t.doneDate && <span className="mt-px text-[13.5px] text-muted">Bez datuma</span>}
                {t.note && <span className="mt-px line-clamp-1 text-[13.5px] wrap-anywhere text-muted">{t.note}</span>}
              </button>
            </li>
          )
        })}
      </ul>

      {draft !== undefined && (
        <form
          data-unsaved={draft.trim() ? '' : undefined}
          onSubmit={(e) => {
            e.preventDefault()
            if (draft.trim()) onAdd(draft.trim())
            input.current?.focus()
          }}
          className="flex items-center rounded-button focus-within:shadow-focus"
        >
          <button type="submit" aria-label="Spremi obavezu" className="grid size-11 flex-none place-items-center text-accent">
            <Icon name="check" />
          </button>
          <input
            ref={input}
            autoFocus
            value={draft}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') close() }}
            placeholder="Nova obaveza"
            aria-label={`Nova obaveza u kategoriji ${category.name}`}
            autoComplete="off"
            enterKeyHint="done"
            className="h-11 min-w-0 flex-1 bg-transparent px-1 text-[16px] outline-none placeholder:text-muted"
          />
        </form>
      )}
    </section>
  )
}
