import { useRef, type RefObject } from 'react'
import type { Category, Task } from '../../data/types'
import { formatShort, type DateStr } from '../../domain/dates'
import { frequencyName } from '../../domain/events'
import type { Occurrence } from '../../domain/recurrence'
import { isOverdue, type Entry } from '../../domain/tasks'
import { Button } from '../../ui/Button'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { Checkmark } from '../../ui/Checkmark'
import { Icon } from '../../ui/icons'
import { openPicker } from '../../ui/openPicker'
import { useSlide } from '../../ui/useSlide'
import type { EventTarget } from '../events/EventDialog'

/** Nedovršen brzi unos. */
export interface Draft {
  title: string
  time: string
}

interface Props {
  category: Category
  tasks: Task[]
  /** Obaveze i događaji redom kojim se prikazuju. */
  entries: Entry[]
  today: DateStr
  /** Pojavljivanja za koja je trening već zapisan. */
  trained: Set<string>
  /** `undefined` dok brzi unos nije otvoren. */
  draft: Draft | undefined
  onDraft: (draft: Draft | undefined) => void
  onAdd: (draft: Draft) => void
  onToggle: (task: Task) => void
  onEdit: (task: Task) => void
  onEditEvent: (target: EventTarget) => void
  onTrain: (occurrence: Occurrence) => void
}

export const EMPTY_DRAFT: Draft = { title: '', time: '' }

const card = 'rounded-group bg-fill shadow-hairline'

export function CategoryGroup({ tasks, draft, onDraft, onAdd, ...list }: Props) {
  const { category, entries } = list
  const input = useRef<HTMLInputElement>(null)
  const open = tasks.filter((t) => !t.doneDate).length
  const addLabel = `Dodaj u ${category.name}`

  // Prazna kategorija je cijela poziv na unos.
  if (draft === undefined && !entries.length) {
    return (
      <button
        type="button"
        data-add={category.id}
        aria-label={addLabel}
        onClick={() => onDraft(EMPTY_DRAFT)}
        className={`${card} flex min-h-[64px] w-full landscape:min-h-[88px] items-center gap-2.5 py-2 pr-[19px] pl-3.5 text-left active:bg-active`}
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
          onClick={() => (draft === undefined ? onDraft(EMPTY_DRAFT) : input.current?.focus())}
          className="grid size-11 flex-none place-items-center rounded-button text-accent active:bg-active"
        >
          <Icon name="plus" />
        </button>
      </div>

      <EntryList {...list} />

      {draft && <QuickAdd ref={input} category={category} draft={draft} onDraft={onDraft} onAdd={onAdd} onClose={close} />}
    </section>
  )
}

type ListProps = Pick<Props, 'category' | 'entries' | 'today' | 'trained' | 'onToggle' | 'onEdit' | 'onEditEvent' | 'onTrain'>

function EntryList({ entries, onToggle, onEdit, ...events }: ListProps) {
  const list = useSlide<HTMLUListElement>()
  return (
    <ul ref={list} className="relative">
      {entries.map((e) => (
        <li key={e.id} data-key={e.id} className="flex items-stretch">
          {e.kind === 'event'
            ? <EventRow occurrence={e.occurrence} done={events.trained.has(e.id)} {...events} />
            : <TaskRow task={e.task} today={events.today} onToggle={onToggle} onEdit={onEdit} />}
        </li>
      ))}
    </ul>
  )
}

const timeClass = 'min-w-11 flex-none text-[15px] font-semibold tabular-nums'

interface EventRowProps extends Pick<Props, 'category' | 'today' | 'onEditEvent' | 'onTrain'> {
  occurrence: Occurrence
  /** Trening za ovo pojavljivanje je zapisan. */
  done: boolean
}

function EventRow({ occurrence, category, today, done, onEditEvent, onTrain }: EventRowProps) {
  const { event, start, end } = occurrence
  const details = [
    end > start ? `${formatShort(start, today)} – ${formatShort(end, today)}` : event.endTime && `do ${event.endTime}`,
    event.recurrence && `ponavlja se ${frequencyName(event)}`,
    event.note,
  ].filter(Boolean).join(', ')
  return (
    <>
      {/* Oznaka stoji u stupcu kvačica, da su sva vremena poravnata. */}
      <span className="grid w-11 flex-none place-items-center">
        <span className="h-[26px] w-[3px] rounded-full" style={{ background: `var(--n${category.shade})` }} />
      </span>
      <button
        type="button"
        aria-label={[`Uredi događaj: ${event.title}`, event.startTime ?? 'cijeli dan'].join(', ')}
        onClick={() => onEditEvent({ event, start })}
        className="flex min-h-11 min-w-0 flex-1 items-center rounded-button p-1 text-left leading-tight active:bg-active"
      >
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className={timeClass}>{event.startTime ?? 'Cijeli dan'}</span>
          <span className="flex min-w-0 flex-col">
            <span className="font-medium wrap-anywhere">{event.title}</span>
            {details && <span className="mt-px line-clamp-2 text-[13.5px] wrap-anywhere text-muted">{details}</span>}
          </span>
        </span>
      </button>
      {/* Plan se može odraditi tek kad dođe na red. */}
      {category.isTraining && (done ? (
        <span className="flex flex-none items-center gap-[5px] px-2 text-[15px]"><Icon name="check" className="size-[18px] text-accent" />Odrađeno</span>
      ) : start <= today && (
        <Button aria-label={`Odrađeno: ${event.title}`} className="flex-none self-center px-[13px] text-[15px]" onClick={() => onTrain(occurrence)}>Odrađeno</Button>
      ))}
    </>
  )
}

function TaskRow({ task: t, today, onToggle, onEdit }: { task: Task } & Pick<Props, 'today' | 'onToggle' | 'onEdit'>) {
  const overdue = isOverdue(t, today)
  return (
    <>
      <Checkmark checked={!!t.doneDate} label={`Gotovo: ${t.title}`} onChange={() => onToggle(t)} />
      <button
        type="button"
        aria-label={['Uredi: ' + t.title, t.time, overdue && 'zaostalo'].filter(Boolean).join(', ')}
        onClick={() => onEdit(t)}
        className="flex min-h-11 min-w-0 flex-1 items-center rounded-button p-1 text-left leading-tight active:bg-active"
      >
        <span className="flex min-w-0 items-baseline gap-2.5">
          {t.time && <span className={`${timeClass} ${t.doneDate ? 'text-muted' : ''}`}>{t.time}</span>}
          <span className="flex min-w-0 flex-col">
            <span className={`wrap-anywhere ${t.doneDate ? 'text-muted line-through decoration-1' : ''}`}>{t.title}</span>
            {overdue && (
              <span className="mt-px flex items-center gap-1 text-[13.5px] text-muted">
                <Icon name="clock" className="size-3.5" />Zaostalo od {formatShort(t.date!, today)}
              </span>
            )}
            {!t.date && !t.doneDate && <span className="mt-px text-[13.5px] text-muted">Bez datuma</span>}
            {t.note && <span className="mt-px line-clamp-1 text-[13.5px] wrap-anywhere text-muted">{t.note}</span>}
          </span>
        </span>
      </button>
    </>
  )
}

interface QuickAddProps extends Pick<Props, 'category' | 'onDraft' | 'onAdd'> {
  ref: RefObject<HTMLInputElement | null>
  draft: Draft
  onClose: () => void
}

function QuickAdd({ ref, category, draft, onDraft, onAdd, onClose }: QuickAddProps) {
  const title = draft.title.trim()
  return (
    <form
      data-unsaved={title ? '' : undefined}
      onSubmit={(e) => {
        e.preventDefault()
        if (title) onAdd({ ...draft, title })
        ref.current?.focus()
      }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
      className="flex items-center rounded-button focus-within:shadow-focus"
    >
      <button type="submit" aria-label="Spremi obavezu" className="grid size-11 flex-none place-items-center text-accent">
        <Icon name="check" />
      </button>
      <input
        ref={ref}
        autoFocus
        value={draft.title}
        onChange={(e) => onDraft({ ...draft, title: e.target.value })}
        placeholder="Nova obaveza"
        aria-label={`Nova obaveza u kategoriji ${category.name}`}
        autoComplete="off"
        enterKeyHint="done"
        className="h-11 min-w-0 flex-1 bg-transparent px-1 text-[16px] outline-none placeholder:text-muted"
      />
      <label className="relative grid h-11 min-w-11 flex-none place-items-center rounded-button text-[15px] font-semibold tabular-nums has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring">
        {draft.time ? <span className="px-2">{draft.time}</span> : <Icon name="clock" className="size-5 text-accent" />}
        <input
          type="time"
          aria-label="Vrijeme nove obaveze (neobavezno)"
          value={draft.time}
          onChange={(e) => onDraft({ ...draft, time: e.target.value })}
          onClick={openPicker}
          className="time-overlay"
        />
      </label>
      {draft.time && (
        <button
          type="button"
          aria-label="Ukloni vrijeme"
          onClick={() => { onDraft({ ...draft, time: '' }); ref.current?.focus() }}
          className="grid size-11 flex-none place-items-center rounded-button text-muted active:bg-active"
        >
          <Icon name="close" className="size-[18px]" />
        </button>
      )}
    </form>
  )
}
