import { useState } from 'react'
import { addEvent, deleteEvent, deleteOccurrence, restoreEvent, restoreOccurrence, updateEvent } from '../../data/events'
import type { Category, PlannerEvent, Recurrence, TimeStr } from '../../data/types'
import { formatDay, formatShort, type DateStr } from '../../domain/dates'
import { eventError, FREQUENCIES, frequencyName, type EventFields } from '../../domain/events'
import { movesSeries } from '../../domain/recurrence'
import { Button } from '../../ui/Button'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'

/** Novi događaj na danu, po potrebi s vremenom, ili postojeći, otvoren na jednom svom pojavljivanju (`start`). */
export type EventTarget =
  | { event?: undefined; date: DateStr; categoryId: string; startTime?: TimeStr; endTime?: TimeStr }
  | { event: PlannerEvent; start: DateStr }

interface Props {
  target: EventTarget | undefined
  categories: Category[]
  today: DateStr
  onClose: () => void
}

type Step = 'form' | 'delete' | 'moved'

export function EventDialog({ target, onClose, ...props }: Props) {
  const [step, setStep] = useState<Step>('form')
  const close = () => { setStep('form'); onClose() }
  const title = {
    form: target?.event ? 'Događaj' : 'Novi događaj',
    delete: 'Obrisati događaj?',
    moved: 'Vratiti obrisana pojavljivanja?',
  }[step]
  return (
    <Dialog open={!!target} title={title} onClose={close}>
      {target && <EventForm target={target} step={step} onStep={setStep} onClose={close} {...props} />}
    </Dialog>
  )
}

interface FormProps extends Omit<Props, 'target'> {
  target: EventTarget
  step: Step
  onStep: (step: Step) => void
}

function EventForm({ target, categories, today, step, onStep, onClose }: FormProps) {
  const { event } = target
  const times = target.event ?? target
  const [title, setTitle] = useState(event?.title ?? '')
  const [categoryId, setCategoryId] = useState(event?.categoryId ?? (target.event ? '' : target.categoryId))
  const [date, setDate] = useState(event?.date ?? (target.event ? '' : target.date))
  const [endDate, setEndDate] = useState(event?.endDate ?? '')
  const [allDay, setAllDay] = useState(!times.startTime)
  const [startTime, setStartTime] = useState(times.startTime ?? '')
  const [endTime, setEndTime] = useState(times.endTime ?? '')
  const [freq, setFreq] = useState<Recurrence['freq'] | ''>(event?.recurrence?.freq ?? '')
  const [until, setUntil] = useState(event?.recurrence?.until ?? '')
  const [note, setNote] = useState(event?.note ?? '')
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)

  // Brisanje gumbom ne javlja `change` obrascu.
  const optional = (set: (value: string) => void) => (value: string) => { setError(undefined); set(value) }

  const fields: EventFields = {
    title: title.trim(),
    categoryId,
    date,
    endDate: endDate || undefined,
    startTime: (!allDay && startTime) || undefined,
    endTime: (!allDay && endTime) || undefined,
    recurrence: freq ? { freq, ...(until && { until }) } : undefined,
    note: note.trim() || undefined,
  }

  /** Jedan upis i kad se gumb dodirne dvaput. */
  async function write(action: () => Promise<unknown>, message?: string, undo?: () => Promise<unknown>) {
    if (saving) return
    setSaving(true)
    if (await saved(action())) {
      onClose()
      if (message) showToast(message, undo && (() => { void saved(undo()) }))
    } else setSaving(false)
  }

  const save = () => {
    if (!event) return write(() => addEvent(fields), `Dodano: ${fields.title}, ${formatShort(date, today)}`)
    return write(() => updateEvent(event.id, fields), date === event.date ? undefined : `Događaj sada počinje ${formatShort(date, today)}`)
  }

  function submit() {
    const problem = eventError(fields)
    setError(problem)
    if (problem) return
    if (event?.excludedDates.length && movesSeries(event, fields)) onStep('moved')
    else void save()
  }

  const removeAll = () => {
    const { id, recurrence } = event!
    void write(() => deleteEvent(id), recurrence ? 'Cijeli niz je obrisan' : 'Događaj je obrisan', () => restoreEvent(event!))
  }
  const removeOne = (start: DateStr) =>
    write(() => deleteOccurrence(event!.id, start), `Obrisano samo ${formatShort(start, today)}`, () => restoreOccurrence(event!, start))

  if (step === 'delete' && target.event) {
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

  return (
    <form
      className="grid gap-3.5"
      // Poruka vrijedi samo za unos na koji se odnosi.
      onChange={() => setError(undefined)}
      onSubmit={(e) => { e.preventDefault(); submit() }}
    >
      {event?.recurrence && (
        <p className="-mt-2 text-[14px] text-muted">Ponavlja se {frequencyName(event)}. Izmjene vrijede za cijeli niz.</p>
      )}
      <Field label="Naslov">
        {(id) => (
          <input id={id} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />
        )}
      </Field>
      <Field label="Kategorija">
        {(id) => (
          <select id={id} className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      </Field>
      <div className={pair}>
        <Field label={event?.recurrence ? 'Početak niza' : 'Datum'}>
          {(id) => <input id={id} type="date" max={MAX_DATE} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required />}
        </Field>
        <Optional label="Završetak (neobavezno)" clearLabel="Ukloni datum završetka" type="date" value={endDate} onChange={optional(setEndDate)} />
      </div>
      <Choices
        legend="Trajanje"
        name="allDay"
        value={allDay ? 'day' : 'time'}
        onChange={(v) => setAllDay(v === 'day')}
        choices={[{ value: 'day', content: 'Cijeli dan' }, { value: 'time', content: 'S vremenom' }]}
      />
      {!allDay && (
        <div className={pair}>
          <Field label="Od">
            {(id) => <input id={id} type="time" className={inputClass} value={startTime} onChange={(e) => setStartTime(e.target.value)} required />}
          </Field>
          <Optional label="Do (neobavezno)" clearLabel="Ukloni vrijeme završetka" type="time" value={endTime} onChange={optional(setEndTime)} />
        </div>
      )}
      <div className={pair}>
        <Field label="Ponavljanje">
          {(id) => (
            <select id={id} className={inputClass} value={freq} onChange={(e) => setFreq(e.target.value as typeof freq)}>
              <option value="">Ne ponavlja se</option>
              {FREQUENCIES.map(([key, name]) => <option key={key} value={key}>{name[0].toUpperCase() + name.slice(1)}</option>)}
            </select>
          )}
        </Field>
        {freq && <Optional label="Do datuma (neobavezno)" clearLabel="Ukloni kraj ponavljanja" type="date" value={until} onChange={optional(setUntil)} />}
      </div>
      <Field label="Bilješka">
        {(id) => <textarea id={id} rows={2} className={`${inputClass} resize-none`} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <div role="alert">
        {error && <p className="rounded-button bg-active px-3 py-2.5 text-[15px] font-medium">{error}</p>}
      </div>
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        undoable
        onDelete={event && (() => (event.recurrence ? onStep('delete') : removeAll()))}
      />
    </form>
  )
}

const pair = 'grid grid-cols-2 gap-2.5 *:min-w-0'
/** Preglednici inače primaju i godine s više od četiri znamenke. */
const MAX_DATE = '9999-12-31'

interface OptionalProps {
  label: string
  clearLabel: string
  type: 'date' | 'time'
  value: string
  onChange: (value: string) => void
}

/** Neobavezno polje s gumbom za brisanje, jer ga birač na iPadu ne nudi uvijek. */
function Optional({ label, clearLabel, type, value, onChange }: OptionalProps) {
  return (
    <Field label={label}>
      {(id) => (
        <div className="relative">
          <input
            id={id}
            type={type}
            max={type === 'date' ? MAX_DATE : undefined}
            className={`${inputClass} ${value ? '!pr-11' : ''}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          {value && (
            <button
              type="button"
              aria-label={clearLabel}
              onClick={() => onChange('')}
              className="absolute top-px right-0 grid size-11 place-items-center rounded-button text-muted active:bg-active"
            >
              <Icon name="close" className="size-[18px]" />
            </button>
          )}
        </div>
      )}
    </Field>
  )
}
