import { useState } from 'react'
import {
  addEvent, deleteEvent, deleteOccurrence, eventToTask, restoreEvent, restoreOccurrence, taskToEvent, updateEvent,
} from '../../data/events'
import { addTask, updateTask, type TaskFields } from '../../data/tasks'
import type { Category, PlannerEvent, Recurrence, StudyKind, Task, TimeStr, Undo } from '../../data/types'
import { formatDay, formatShort, type DateStr } from '../../domain/dates'
import { eventError, FREQUENCIES, frequencyName, type EventFields } from '../../domain/events'
import { movesSeries } from '../../domain/recurrence'
import { STUDY_CHOICES, studyChoice, type StudyChoice } from '../../domain/study'
import { Button } from '../../ui/Button'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { MAX_DATE, OptionalField } from '../../ui/OptionalField'
import { saved, showToast } from '../../ui/toast'
import { CategoryDialog } from '../day/CategoryDialog'
import { removeTask } from '../day/removeTask'

interface NewItem {
  create: 'task' | 'event'
  date: DateStr
  categoryId: string
  startTime?: TimeStr
  endTime?: TimeStr
  /** Vrsta s kojom se obrazac otvara u kategoriji Faks. */
  studyKind?: StudyKind
  /** Kratak unos obaveze za prikazani dan. Kategorija se po potrebi stvara usput. */
  brief?: boolean
}

/** Novi unos, postojeća obaveza ili postojeći događaj, otvoren na jednom svom pojavljivanju (`start`). */
export type ItemTarget = NewItem | { task: Task } | { event: PlannerEvent; start: DateStr }

interface Props {
  target: ItemTarget | undefined
  categories: Category[]
  today: DateStr
  /** Na ekranu Faks kategorija je poznata, pa je predavanja, vježbe i ispiti ne traže. */
  inStudy?: boolean
  /** Poruka nakon spremanja obaveze, npr. ako se više ne vidi na ekranu. */
  taskMessage?: (task: TaskFields & Pick<Task, 'doneDate'>) => string | undefined
  onClose: () => void
}

type Step = 'form' | 'delete' | 'moved' | 'single'

function initial(target: ItemTarget): { isTask: boolean; categoryId: string; choice: StudyChoice | undefined } {
  if ('task' in target) return { isTask: true, categoryId: target.task.categoryId, choice: 'task' }
  if ('event' in target) return { isTask: false, categoryId: target.event.categoryId, choice: target.event.studyKind }
  const isTask = target.create === 'task'
  return { isTask, categoryId: target.categoryId, choice: target.studyKind ?? (isTask ? 'task' : undefined) }
}

/**
 * Jedini obrazac za obaveze i događaje. Vrsta postoji samo u kategoriji Faks: ondje
 * odlučuje i hoće li se spremiti obaveza ili događaj, a drugdje unos ostaje što je bio.
 */
export function ItemDialog({ target, categories, onClose, ...props }: Props) {
  const [step, setStep] = useState<Step>('form')
  const [chosenCategory, setCategoryId] = useState<string>()
  const [chosen, setChosen] = useState<StudyChoice>()
  const [creating, setCreating] = useState(false)
  const close = () => { setStep('form'); setCategoryId(undefined); setChosen(undefined); onClose() }

  const start = target && initial(target)
  const categoryId = chosenCategory ?? start?.categoryId ?? ''
  const isStudy = !!categories.find((c) => c.id === categoryId)?.isStudy
  const type = isStudy ? chosen ?? start?.choice : start?.isTask ? 'task' : undefined

  const isNew = !!target && 'create' in target
  const form = type ? studyChoice(type)[isNew ? 'fresh' : 'name'] : isNew ? 'Novi događaj' : 'Događaj'
  const title = { form, delete: 'Obrisati događaj?', moved: 'Vratiti obrisana pojavljivanja?', single: 'Zadržati samo jedan dan?' }[step]
  return (
    <>
      <Dialog open={!!target} title={title} onClose={close}>
        {target && (
          <ItemForm
            {...props}
            target={target}
            categories={categories}
            categoryId={categoryId}
            isStudy={isStudy}
            type={type}
            step={step}
            onStep={setStep}
            onCategory={setCategoryId}
            onNewCategory={() => setCreating(true)}
            onType={setChosen}
            onClose={close}
          />
        )}
      </Dialog>
      <CategoryDialog open={creating} onClose={() => setCreating(false)} onCreated={setCategoryId} />
    </>
  )
}

interface FormProps extends Omit<Props, 'target'> {
  target: ItemTarget
  categoryId: string
  isStudy: boolean
  /** `undefined` je događaj bez vrste. */
  type: StudyChoice | undefined
  step: Step
  onStep: (step: Step) => void
  onCategory: (id: string) => void
  onNewCategory: () => void
  onType: (type: StudyChoice) => void
}

const NEW = 'nova'

function ItemForm({ target, categories, today, inStudy, taskMessage, categoryId, isStudy, type, step, onStep, onCategory, onNewCategory, onType, onClose }: FormProps) {
  const task = 'task' in target ? target.task : undefined
  const event = 'event' in target ? target.event : undefined
  const fresh = 'create' in target ? target : undefined
  const old = task ?? event
  const times = event ?? fresh

  const [title, setTitle] = useState(old?.title ?? '')
  const [chosenDate, setDate] = useState<string>()
  const [endDate, setEndDate] = useState(event?.endDate ?? '')
  const [startTime, setStartTime] = useState(task?.time ?? times?.startTime ?? '')
  const [endTime, setEndTime] = useState(times?.endTime ?? '')
  // Samo za događaj bez vrste; ostali cijeli dan prepoznaju po praznom vremenu.
  const [allDay, setAllDay] = useState(!startTime)
  const [chosenFreq, setFreq] = useState<Recurrence['freq'] | ''>()
  const [until, setUntil] = useState(event?.recurrence?.until ?? '')
  const [note, setNote] = useState(old?.note ?? '')
  const [brief, setBrief] = useState(!!fresh?.brief)
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)

  const isTask = type === 'task'
  const isExam = type === 'exam'
  const isLesson = type === 'lecture' || type === 'exercise'
  /** Od niza ostaje samo dan na kojem je otvoren. */
  const single = !!event?.recurrence && (isTask || isExam)
  const date = chosenDate ?? (single && 'start' in target ? target.start : old ? old.date ?? '' : fresh!.date)
  const freq = isTask || isExam ? '' : chosenFreq ?? event?.recurrence?.freq ?? (fresh && isLesson ? 'weekly' : '')
  const from = type || !allDay ? startTime : ''

  // Brisanje gumbom ne javlja `change` obrascu.
  const optional = (set: (value: string) => void) => (value: string) => { setError(undefined); set(value) }
  const changeStart = (value: string) => { setStartTime(value); setAllDay(!value) }

  function pick(next: StudyChoice) {
    // Vrijeme skriveno iza "Cijeli dan" ne smije se vratiti samo od sebe.
    if (!type && allDay) { setStartTime(''); setEndTime('') }
    if (next !== 'task') setBrief(false)
    onType(next)
  }

  const taskFields: TaskFields = {
    title: title.trim(), categoryId, date: date || undefined, time: (date && from) || undefined, note: note.trim() || undefined,
  }
  const fields: EventFields = {
    title: title.trim(),
    categoryId,
    date,
    endDate: endDate || undefined,
    startTime: from || undefined,
    endTime: (from && endTime) || undefined,
    recurrence: freq ? { freq, ...(until && { until }) } : undefined,
    studyKind: type === 'task' ? undefined : type,
    note: note.trim() || undefined,
  }

  /** Jedan upis i kad se gumb dodirne dvaput. */
  async function write<T>(action: () => Promise<T>, message?: string, undo?: (result: T) => Promise<unknown>) {
    if (saving) return
    setSaving(true)
    let result: T
    if (await saved(action().then((r) => { result = r }))) {
      onClose()
      if (message) showToast(message, undo && (() => { void saved(undo(result)) }))
    } else setSaving(false)
  }

  function save() {
    const undo = (back: Undo) => back()
    const changed = type && `Pretvoreno u ${studyChoice(type).into}`
    if (isTask) {
      if (event) return write(() => eventToTask(event.id, taskFields), changed, undo)
      if (task) return write(() => updateTask(task.id, taskFields), taskMessage?.({ ...task, ...taskFields }))
      // Na kratkom unosu obaveza se odmah vidi, a iz Kalendara možda i ne.
      const added = fresh!.create === 'event' ? `Dodano: ${taskFields.title}` : undefined
      return write(() => addTask(taskFields), taskMessage?.(taskFields) ?? added)
    }
    if (task) return write(() => taskToEvent(task.id, fields), changed, undo)
    if (!event) return write(() => addEvent(fields), `Dodano: ${fields.title}, ${formatShort(date, today)}`)
    if (type && type !== event.studyKind) return write(() => updateEvent(event.id, fields), changed, undo)
    return write(() => updateEvent(event.id, fields), date === event.date ? undefined : `Događaj sada počinje ${formatShort(date, today)}`)
  }

  function submit() {
    const problem = isTask ? undefined : eventError(fields)
    setError(problem)
    if (problem) return
    if (single) onStep('single')
    else if (event?.excludedDates.length && !isTask && movesSeries(event, fields)) onStep('moved')
    else void save()
  }

  const removeAll = () => {
    const { id, recurrence } = event!
    void write(() => deleteEvent(id), recurrence ? 'Cijeli niz je obrisan' : 'Događaj je obrisan', () => restoreEvent(event!))
  }
  const removeOne = (start: DateStr) =>
    write(() => deleteOccurrence(event!.id, start), `Obrisano samo ${formatShort(start, today)}`, () => restoreOccurrence(event!, start))

  if (step === 'delete' && 'event' in target) {
    return (
      <div className="grid gap-2">
        <p className="mb-2 wrap-anywhere">{target.event.title} ponavlja se {frequencyName(target.event)}.</p>
        <Button className="min-h-[50px] px-3.5" onClick={() => removeOne(target.start)}>Samo {formatDay(target.start).toLowerCase()}</Button>
        <Button className="min-h-[50px] px-3.5" onClick={removeAll}>Cijeli niz</Button>
        <Button variant="plain" className="min-h-[50px]" onClick={() => onStep('form')}>Odustani</Button>
      </div>
    )
  }

  if (step === 'moved' && event) {
    return (
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <p>
          Promijenjen je početak ili učestalost niza. Pojedinačno obrisani dani ({event.excludedDates.map((d) => formatShort(d, today)).join(', ')}) time
          se mogu ponovno pojaviti.
        </p>
        <p className="text-[15px] text-muted">Zapisi odrađenih treninga ostaju.</p>
        <DialogActions submit="Spremi promjenu" onCancel={() => onStep('form')} />
      </form>
    )
  }

  if (step === 'single' && event) {
    return (
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <p className="wrap-anywhere">
          {event.title} ponavlja se {frequencyName(event)}. Od cijelog niza ostaje samo {isTask ? 'jedna obaveza' : 'jedan ispit'}
          {date ? `, ${formatDay(date).toLowerCase()}` : ', bez datuma'}.
        </p>
        <p className="text-[15px] text-muted">Svi ostali dani niza nestaju iz rasporeda.</p>
        <DialogActions submit={`Pretvori u ${studyChoice(type!).into}`} onCancel={() => onStep('form')} />
      </form>
    )
  }

  const endDateField = <OptionalField label="Završetak (neobavezno)" clearLabel="Ukloni datum završetka" type="date" value={endDate} onChange={optional(setEndDate)} />
  const endTimeField = <OptionalField label="Do (neobavezno)" clearLabel="Ukloni vrijeme završetka" type="time" value={endTime} onChange={optional(setEndTime)} />
  const untilField = <OptionalField label="Do datuma (neobavezno)" clearLabel="Ukloni kraj ponavljanja" type="date" value={until} onChange={optional(setUntil)} />
  const dateField = (label: string) => (
    <Field label={event?.recurrence && freq ? 'Početak niza' : label}>
      {(id) => <input id={id} type="date" max={MAX_DATE} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required />}
    </Field>
  )
  const timeField = (label: string, value: string, set: (value: string) => void) => (
    <Field label={label}>
      {(id) => <input id={id} type="time" className={inputClass} value={value} onChange={(e) => set(e.target.value)} required />}
    </Field>
  )
  const categoryField = (
    <Field label="Kategorija">
      {(id) => (
        <select
          id={id}
          className={inputClass}
          value={categoryId}
          // Odustajanjem od nove kategorije ostaje dosadašnji izbor.
          onChange={(e) => (e.target.value === NEW ? onNewCategory() : onCategory(e.target.value))}
        >
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          {fresh?.brief && <option value={NEW}>Nova kategorija…</option>}
        </select>
      )}
    </Field>
  )

  return (
    <form
      className="grid gap-3.5"
      // Poruka vrijedi samo za unos na koji se odnosi.
      onChange={() => setError(undefined)}
      onSubmit={(e) => { e.preventDefault(); submit() }}
    >
      {event?.recurrence && !single && (
        <p className="-mt-2 text-[14px] text-muted">Ponavlja se {frequencyName(event)}. Izmjene vrijede za cijeli niz.</p>
      )}
      {isStudy && (
        <Choices
          legend="Vrsta"
          name="studyKind"
          even
          value={type}
          onChange={pick}
          choices={STUDY_CHOICES.map(({ value, name }) => ({
            value,
            content: <span className="grid justify-items-center gap-1 text-[14px] leading-tight"><Icon name={value} />{name}</span>,
          }))}
        />
      )}
      <Field label={isLesson ? 'Predmet' : isExam ? 'Naziv' : 'Naslov'}>
        {(id) => (
          <input
            id={id}
            data-autofocus={brief ? '' : undefined}
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            pattern={NOT_BLANK}
            autoComplete="off"
          />
        )}
      </Field>

      {brief && isTask ? (
        <div className={pair}>
          {categoryField}
          <OptionalField label="Vrijeme (neobavezno)" clearLabel="Ukloni vrijeme" type="time" value={startTime} onChange={changeStart} />
        </div>
      ) : (isTask || !type) && categoryField}

      {isTask && !brief && (
        <>
          <Field label="Datum (neobavezno)">
            {(id) => (
              <div className="flex gap-2">
                <input id={id} type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
                {date && <Button className="flex-none px-3.5" onClick={() => setDate('')}>Bez datuma</Button>}
              </div>
            )}
          </Field>
          <Field label={date ? 'Vrijeme (neobavezno)' : 'Vrijeme (prvo odaberi datum)'}>
            {(id) => (
              <div className="flex gap-2">
                {/* Bez datuma nema ni vremena; vraćanjem datuma prije spremanja vraća se i ono. */}
                <input id={id} type="time" disabled={!date} className={`${inputClass} disabled:opacity-60`} value={date && startTime} onChange={(e) => changeStart(e.target.value)} />
                {date && startTime && <Button className="flex-none px-3.5" onClick={() => changeStart('')}>Bez vremena</Button>}
              </div>
            )}
          </Field>
        </>
      )}

      {!type && (
        <>
          <div className={pair}>{dateField('Datum')}{endDateField}</div>
          <Choices
            legend="Trajanje"
            name="allDay"
            value={allDay ? 'day' : 'time'}
            onChange={(v) => setAllDay(v === 'day')}
            choices={[{ value: 'day', content: 'Cijeli dan' }, { value: 'time', content: 'S vremenom' }]}
          />
          {!allDay && <div className={pair}>{timeField('Od', startTime, setStartTime)}{endTimeField}</div>}
          <div className={pair}>
            <Field label="Ponavljanje">
              {(id) => (
                <select id={id} className={inputClass} value={freq} onChange={(e) => setFreq(e.target.value as Recurrence['freq'] | '')}>
                  <option value="">Ne ponavlja se</option>
                  {FREQUENCIES.map(([key, name]) => <option key={key} value={key}>{capital(name)}</option>)}
                </select>
              )}
            </Field>
            {freq && untilField}
          </div>
        </>
      )}

      {(isLesson || isExam) && (
        <>
          {task && !date && <p className="rounded-button bg-active px-3 py-2.5 text-[15px]">Obaveza nema datum. Odaberi ga prije pretvaranja.</p>}
          {isLesson ? (
            <>
              {inStudy ? dateField('Dan') : <div className={pair}>{categoryField}{dateField('Dan')}</div>}
              <div className={pair}>{timeField('Početak', startTime, changeStart)}{timeField('Kraj', endTime, setEndTime)}</div>
            </>
          ) : (
            <div className={pair}>
              {!inStudy && <div className="col-span-2">{categoryField}</div>}
              {dateField('Datum')}
              <OptionalField label="Vrijeme (neobavezno)" clearLabel="Ukloni vrijeme" type="time" value={startTime} onChange={optional(changeStart)} />
            </div>
          )}
          {/* Već upisan završetak ne smije se izgubiti bez traga. */}
          {(endDate || event?.endDate || (isExam && startTime && (endTime || event?.endTime))) && (
            <div className={pair}>
              {(endDate || event?.endDate) && endDateField}
              {isExam && startTime && (endTime || event?.endTime) && endTimeField}
            </div>
          )}
          {isLesson && (
            <>
              <Choices
                legend="Ponavljanje"
                name="freq"
                value={freq}
                onChange={setFreq}
                choices={[
                  ...FREQUENCIES.filter(([key]) => key === 'weekly' || key === event?.recurrence?.freq).map(([value, name]) => ({ value, content: capital(name) })),
                  { value: '' as const, content: 'Ne ponavlja se' },
                ]}
              />
              {freq && untilField}
            </>
          )}
        </>
      )}

      {!(brief && isTask) && (
        <Field label={isLesson ? 'Dvorana ili bilješka' : 'Bilješka'}>
          {(id) => <textarea id={id} rows={isLesson ? 1 : 2} className={`${inputClass} resize-none`} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      )}
      <div role="alert">
        {error && <p className="rounded-button bg-active px-3 py-2.5 text-[15px] font-medium">{error}</p>}
      </div>
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        undoable
        onDelete={
          task ? async () => { if (await removeTask(task)) onClose() }
          : event && (() => (event.recurrence ? onStep('delete') : removeAll()))
        }
      />
    </form>
  )
}

const pair = 'grid grid-cols-2 gap-2.5 *:min-w-0'
const capital = (name: string) => name[0].toUpperCase() + name.slice(1)
