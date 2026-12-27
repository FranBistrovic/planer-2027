import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import {
  deleteMedication, restoreMedication, saveMedication, setMedicationState, useMedications, type MedicationWithPlan,
} from '../../data/medications'
import type { DayPart, MedicationPlan } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { DAY_PARTS, describePlan, partLabel, WEEKDAYS_SHORT } from '../../domain/medications'
import { Button } from '../../ui/Button'
import { Choices, MultiChoices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'
import { useToday } from '../../ui/useToday'

/** Vraća je li lijek obrisan. */
async function remove(id: string): Promise<boolean> {
  const deletion = deleteMedication(id)
  if (!(await saved(deletion))) return false
  const deleted = await deletion
  if (deleted) showToast('Lijek je obrisan', () => { void saved(restoreMedication(deleted)) })
  else showToast('Lijek ima zapise, pa se može samo arhivirati')
  return !!deleted
}

export function MedicationSettings() {
  const today = useToday()
  const all = useMedications(today)
  const [editing, setEditing] = useState<MedicationWithPlan | 'new'>()
  const close = () => setEditing(undefined)

  // "Uredi lijekove" na Self careu vodi ravno ovamo.
  const title = useRef<HTMLHeadingElement>(null)
  const { hash, key } = useLocation()
  const loaded = !!all
  useEffect(() => {
    if (!loaded || hash !== '#lijekovi') return
    title.current!.focus({ preventScroll: true })
    title.current!.closest('section')!.scrollIntoView()
  }, [loaded, hash, key])
  if (!all) return null

  const current = all.filter((m) => m.plan.state !== 'archived')
  const archived = all.filter((m) => m.plan.state === 'archived')
  const setState = (m: MedicationWithPlan, state: MedicationPlan['state']) =>
    void saved(setMedicationState(m.medication.id, state))

  return (
    <section aria-labelledby="postavke-lijekovi" className="scroll-mt-[var(--inset-top)] rounded-group bg-fill p-4 shadow-hairline">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="postavke-lijekovi" ref={title} tabIndex={-1} className="text-[17px] outline-none">Lijekovi</h2>
          <p className="mt-0.5 text-[15px] text-muted">
            {current.length ? 'Promjene rasporeda vrijede od danas, a prošli dani ostaju isti.' : 'Dodani lijekovi prikazuju se na Početnoj i u Self careu.'}
          </p>
        </div>
        <Button className="grid-flow-col gap-[7px] pr-3.5 pl-[11px]" onClick={() => setEditing('new')}>
          <Icon name="plus" className="size-[18px] text-accent" />Dodaj lijek
        </Button>
      </div>

      {current.length > 0 && (
        <ul className="mt-2">
          {current.map((m) => {
            const paused = m.plan.state === 'paused'
            return (
              <Row key={m.medication.id} item={m} today={today} onEdit={() => setEditing(m)}>
                <Button aria-label={`${paused ? 'Nastavi' : 'Pauziraj'}: ${m.medication.name}`} className="px-3 text-[15px]" onClick={() => setState(m, paused ? 'active' : 'paused')}>
                  {paused ? 'Nastavi' : 'Pauziraj'}
                </Button>
                <Button aria-label={`Arhiviraj: ${m.medication.name}`} className="px-3 text-[15px]" onClick={() => setState(m, 'archived')}>Arhiviraj</Button>
              </Row>
            )
          })}
        </ul>
      )}
      {archived.length > 0 && (
        <>
          <h3 className="mt-3 text-[15px] text-muted">Arhivirani</h3>
          <ul>
            {archived.map((m) => (
              <Row key={m.medication.id} item={m} today={today}>
                <Button aria-label={`Vrati: ${m.medication.name}`} className="px-3 text-[15px]" onClick={() => setState(m, 'active')}>Vrati</Button>
                {!m.hasIntakes && (
                  <Button aria-label={`Obriši: ${m.medication.name}`} className="px-3 text-[15px]" onClick={() => void remove(m.medication.id)}>Obriši</Button>
                )}
              </Row>
            ))}
          </ul>
        </>
      )}

      <Dialog open={!!editing} title={editing === 'new' ? 'Novi lijek' : 'Lijek'} onClose={close}>
        <MedicationForm item={editing === 'new' ? undefined : editing} today={today} onClose={close} />
      </Dialog>
    </section>
  )
}

interface RowProps {
  item: MedicationWithPlan
  today: DateStr
  onEdit?: () => void
  children: ReactNode
}

function Row({ item: { medication, plan }, today, onEdit, children }: RowProps) {
  const text = (
    <span className="min-w-0 leading-tight wrap-anywhere">
      <span className="block font-medium">{medication.name}</span>
      <span className="mt-0.5 block text-[14px] text-muted">
        {plan.state === 'paused' && 'Pauzirano · '}{describePlan(plan, today)}
      </span>
      {medication.note && <span className="mt-0.5 block text-[14px] text-muted">{medication.note}</span>}
    </span>
  )
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hair py-2 first:border-t-0">
      {onEdit ? (
        <button
          type="button"
          aria-label={`Uredi lijek: ${medication.name}`}
          onClick={onEdit}
          className="-ml-2 flex min-h-11 min-w-[200px] flex-1 items-center rounded-button px-2 py-1 text-left active:bg-active"
        >
          {text}
        </button>
      ) : <div className="flex min-h-11 min-w-[200px] flex-1 items-center">{text}</div>}
      <div className="flex gap-2">{children}</div>
    </li>
  )
}

function MedicationForm({ item, today, onClose }: { item: MedicationWithPlan | undefined; today: DateStr; onClose: () => void }) {
  const plan = item?.plan
  const [name, setName] = useState(item?.medication.name ?? '')
  const [amount, setAmount] = useState(plan?.amount ?? '')
  const [note, setNote] = useState(item?.medication.note ?? '')
  const [kind, setKind] = useState<MedicationPlan['kind']>(plan?.kind ?? 'scheduled')
  const [parts, setParts] = useState<DayPart[]>(plan?.slots.map((s) => s.part) ?? [])
  const [times, setTimes] = useState<Partial<Record<DayPart, string>>>(
    Object.fromEntries(plan?.slots.map((s) => [s.part, s.time ?? '']) ?? []),
  )
  const [daily, setDaily] = useState(!plan?.days)
  const [days, setDays] = useState(plan?.days ?? [])
  // Raspored koji je već počeo zadržava početak; inače bi se promijenili prošli dani.
  const started = !!item?.hasPast && plan?.kind === 'scheduled' && plan.start < today
  const [start, setStart] = useState(plan?.kind === 'scheduled' ? plan.start : today)
  const [end, setEnd] = useState(plan?.end ?? '')
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (saving) return
    const scheduled = kind === 'scheduled'
    if (scheduled && !parts.length) return setProblem('Odaberi barem jedno doba dana.')
    if (scheduled && !daily && !days.length) return setProblem('Odaberi barem jedan dan u tjednu.')
    setProblem('')
    setSaving(true)
    const ok = await saved(saveMedication({
      name: name.trim(),
      note: note.trim() || undefined,
      amount: amount.trim() || undefined,
      kind,
      slots: scheduled ? parts.map((part) => (times[part] ? { part, time: times[part] } : { part })) : [],
      days: scheduled && !daily && days.length < 7 ? days : undefined,
      start: scheduled ? start : today,
      end: (scheduled && end) || undefined,
    }, item?.medication.id))
    if (ok) onClose()
    else setSaving(false)
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <Field label="Naziv">
        {(id) => <input id={id} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />}
      </Field>
      <Field label="Količina (neobavezno)">
        {(id) => <input id={id} className={`${inputClass} placeholder:text-muted`} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="npr. 1 tableta" autoComplete="off" />}
      </Field>
      <Choices
        legend="Vrsta"
        name="kind"
        value={kind}
        onChange={(k) => { setKind(k); setProblem('') }}
        choices={[{ value: 'scheduled', content: 'Po rasporedu' }, { value: 'asNeeded', content: 'Po potrebi' }]}
      />
      {kind === 'scheduled' && (
        <>
          <MultiChoices
            legend="Kada"
            values={parts}
            onChange={(p) => { setParts(p); setProblem('') }}
            choices={DAY_PARTS.map(([value, content]) => ({ value, content }))}
          />
          {parts.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              {parts.map((part) => (
                <Field key={part} label={`${partLabel(part)} u (neobavezno)`}>
                  {(id) => (
                    <input id={id} type="time" className={inputClass} value={times[part] ?? ''} onChange={(e) => setTimes({ ...times, [part]: e.target.value })} />
                  )}
                </Field>
              ))}
            </div>
          )}
          <Choices
            legend="Dani"
            name="days"
            value={daily ? 'all' : 'some'}
            onChange={(v) => { setDaily(v === 'all'); setProblem('') }}
            choices={[{ value: 'all', content: 'Svaki dan' }, { value: 'some', content: 'Odabrani dani' }]}
          />
          {!daily && (
            <MultiChoices
              legend="Dani u tjednu"
              values={days}
              onChange={(d) => { setDays(d); setProblem('') }}
              choices={WEEKDAYS_SHORT.map((content, value) => ({ value, content }))}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Početak">
              {(id) => (
                <input id={id} type="date" required disabled={started} min={item?.hasPast && !started ? today : undefined} className={`${inputClass} disabled:opacity-60`} value={start} onChange={(e) => setStart(e.target.value)} />
              )}
            </Field>
            <Field label="Kraj (neobavezno)">
              {(id) => <input id={id} type="date" min={start} className={inputClass} value={end} onChange={(e) => setEnd(e.target.value)} />}
            </Field>
          </div>
        </>
      )}
      <Field label="Bilješka">
        {(id) => <textarea id={id} rows={2} className={`${inputClass} resize-none`} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <p role="alert" className="text-[15px] empty:hidden">{problem}</p>
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        undoable
        onDelete={item && !item.hasIntakes ? async () => { if (await remove(item.medication.id)) onClose() } : undefined}
      />
    </form>
  )
}
