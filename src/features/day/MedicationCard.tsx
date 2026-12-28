import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  deleteIntake, markDose, recordAsNeeded, restoreIntake, setDoseTime, setIntakeTime,
} from '../../data/medications'
import type { MedicationIntake } from '../../data/types'
import { timeNow, type DateStr } from '../../domain/dates'
import { intakeMoment, partLabel, type AsNeeded, type DayMedications, type Dose } from '../../domain/medications'
import { Button } from '../../ui/Button'
import { Checkmark } from '../../ui/Checkmark'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'

/** Drugi dodir u ovom razmaku ne smije odmah poništiti prvi. */
const DOUBLE_TAP_MS = 500

type Editing =
  | { kind: 'dose'; dose: Dose }
  | { kind: 'asNeeded'; item: AsNeeded; intake?: MedicationIntake }

interface Props extends DayMedications {
  date: DateStr
  today: DateStr
  /** Na Self careu kartica stoji i bez lijekova i vodi na njihovo uređivanje. */
  manage?: { any: boolean }
}

export function MedicationCard({ date, today, parts, asNeeded, manage }: Props) {
  const [editing, setEditing] = useState<Editing>()
  const tapped = useRef(new Map<string, number>())
  const future = date > today
  const close = () => setEditing(undefined)

  async function remove(intake: MedicationIntake) {
    const ok = await saved(deleteIntake(intake.id))
    if (ok) showToast('Oznaka je uklonjena', () => { void saved(restoreIntake(intake)) })
    return ok
  }

  function toggle(dose: Dose) {
    const key = `${dose.medication.id} ${dose.part}`
    const now = performance.now()
    if (now - (tapped.current.get(key) ?? -Infinity) < DOUBLE_TAP_MS) return
    tapped.current.set(key, now)
    void (dose.intake ? remove(dose.intake) : saved(markDose(dose, date)))
  }

  /** Danas se bilježi odmah, a za prošli dan treba upisati vrijeme. */
  function record(item: AsNeeded) {
    if (date === today) void saved(recordAsNeeded(item.medication.id, date, timeNow(), item.amount))
    else setEditing({ kind: 'asNeeded', item })
  }

  return (
    <section aria-labelledby="lijekovi" className="glass-still flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2.5 px-1">
        <h2 id="lijekovi" className="text-[17px]">Lijekovi</h2>
        {manage && (
          <Link to="/postavke#lijekovi" className="-mr-1 flex min-h-11 items-center gap-[7px] rounded-button bg-fill pr-3.5 pl-[11px] text-[15px] font-[550] shadow-hairline active:bg-active">
            <Icon name="pen" className="size-[18px] text-accent" />Uredi lijekove
          </Link>
        )}
      </div>
      {!parts.length && !asNeeded.length && (
        <p className="px-1 text-muted">
          {manage?.any ? 'Za ovaj dan nema lijekova u rasporedu.' : 'Još nema dodanih lijekova. Dodaj ih gumbom „Uredi lijekove”.'}
        </p>
      )}
      <div className="one-col grid grid-cols-2 items-start gap-3 empty:hidden">
        {parts.map(({ part, doses }) => (
          <Group key={part} title={partLabel(part)}>
            {doses.map((dose) => (
              <DoseRow
                key={dose.medication.id}
                dose={dose}
                future={future}
                onToggle={() => toggle(dose)}
                onEdit={() => setEditing({ kind: 'dose', dose })}
              />
            ))}
          </Group>
        ))}
        {asNeeded.length > 0 && (
          <Group title="Po potrebi">
            {asNeeded.map((item) => (
              <AsNeededRow
                key={item.medication.id}
                item={item}
                today={today}
                onRecord={() => record(item)}
                onEdit={(intake) => setEditing({ kind: 'asNeeded', item, intake })}
              />
            ))}
          </Group>
        )}
      </div>

      <Dialog open={!!editing} title={editing ? titleOf(editing) : ''} onClose={close}>
        {editing && <IntakeForm editing={editing} date={date} today={today} onClose={close} onRemove={remove} />}
      </Dialog>
    </section>
  )
}

const titleOf = (e: Editing) => (e.kind === 'dose' ? e.dose : e.item).medication.name

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-group bg-fill p-2 shadow-hairline">
      <h3 className="px-2 py-1.5 text-[15px]">{title}</h3>
      <ul>{children}</ul>
    </section>
  )
}

function Name({ name, amount }: { name: string; amount?: string }) {
  return (
    <span className="wrap-anywhere">
      <span className="font-medium">{name}</span>{amount && <span className="text-muted"> {amount}</span>}
    </span>
  )
}

const detail = 'mt-px text-[13.5px] text-muted'

function DoseRow({ dose, future, onToggle, onEdit }: { dose: Dose; future: boolean; onToggle: () => void; onEdit: () => void }) {
  const { medication, part, time, amount, intake } = dose
  const label = `${medication.name}, ${partLabel(part).toLowerCase()}`
  const status = intake ? (intake.time ? `uzeto u ${intake.time}` : 'uzeto') : 'nije označeno'
  const content = (
    <span className="flex min-w-0 items-baseline gap-2.5">
      {time && <span className="min-w-11 flex-none text-[15px] font-semibold tabular-nums">{time}</span>}
      <span className="flex min-w-0 flex-col">
        <Name name={medication.name} amount={amount} />
        {!(future && !intake) && <span className={`${detail} tabular-nums`}>{status}</span>}
        {medication.note && <span className={`${detail} line-clamp-1 wrap-anywhere`}>{medication.note}</span>}
      </span>
    </span>
  )
  // Budući dan samo prikazuje raspored.
  if (future && !intake) return <li className="flex min-h-11 items-center px-2 py-1 leading-tight">{content}</li>
  return (
    <li className="flex items-stretch">
      <Checkmark checked={!!intake} label={`Uzeto: ${label}`} onChange={onToggle} />
      <button
        type="button"
        aria-label={`Vrijeme uzimanja: ${label}, ${status}`}
        onClick={onEdit}
        className="flex min-h-11 min-w-0 flex-1 items-center rounded-button p-1 text-left leading-tight active:bg-active"
      >
        {content}
      </button>
    </li>
  )
}

interface AsNeededProps {
  item: AsNeeded
  today: DateStr
  onRecord: () => void
  onEdit: (intake: MedicationIntake) => void
}

function AsNeededRow({ item, today, onRecord, onEdit }: AsNeededProps) {
  const { medication, amount, available, intakes, last } = item
  return (
    <li className="py-1 pl-2 leading-tight">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <Name name={medication.name} amount={amount} />
          <span className={`${detail} tabular-nums`}>{last ? `Zadnji put ${intakeMoment(last, today)}` : 'Još nije zabilježeno'}</span>
          {medication.note && <span className={`${detail} line-clamp-1 wrap-anywhere`}>{medication.note}</span>}
        </span>
        {available && (
          <Button aria-label={`Zabilježi uzimanje: ${medication.name}`} className="flex-none px-3 text-[15px]" onClick={onRecord}>
            Zabilježi
          </Button>
        )}
      </div>
      {intakes.length > 0 && (
        <div className="-ml-2 flex flex-wrap">
          {intakes.map((intake) => (
            <button
              key={intake.id}
              type="button"
              aria-label={`Ispravi uzimanje: ${medication.name}, ${intake.time}`}
              onClick={() => onEdit(intake)}
              className="flex min-h-11 min-w-11 items-center gap-1 rounded-button px-2 text-[15px] font-semibold tabular-nums active:bg-active"
            >
              <Icon name="check" className="size-[18px] text-accent" />{intake.time}
            </button>
          ))}
        </div>
      )}
    </li>
  )
}

interface FormProps {
  editing: Editing
  date: DateStr
  today: DateStr
  onClose: () => void
  onRemove: (intake: MedicationIntake) => Promise<boolean>
}

function IntakeForm({ editing, date, today, onClose, onRemove }: FormProps) {
  const intake = editing.kind === 'dose' ? editing.dose.intake : editing.intake
  const [time, setTime] = useState(intake ? intake.time ?? '' : date === today ? timeNow() : '')
  // Vrijeme iz rasporeda za prošli dan možda se više ne zna, a po potrebi je uvijek poznato.
  const required = editing.kind === 'asNeeded'
  const [saving, setSaving] = useState(false)

  function save() {
    if (editing.kind === 'dose') return setDoseTime(editing.dose, date, time || undefined)
    if (intake) return setIntakeTime(intake.id, time)
    return recordAsNeeded(editing.item.medication.id, date, time, editing.item.amount)
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        setSaving(true)
        if (await saved(save())) onClose()
        else setSaving(false)
      }}
    >
      <Field label={required ? 'Vrijeme uzimanja' : 'Vrijeme uzimanja (neobavezno)'}>
        {(id) => <input id={id} type="time" required={required} className={inputClass} value={time} onChange={(e) => setTime(e.target.value)} />}
      </Field>
      <DialogActions
        submit={intake ? 'Spremi' : 'Označi uzeto'}
        onCancel={onClose}
        undoable
        deleteLabel="Ukloni oznaku"
        onDelete={intake && (async () => { if (await onRemove(intake)) onClose() })}
      />
    </form>
  )
}
