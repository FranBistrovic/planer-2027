import { useRef, useState } from 'react'
import { deleteEntry, saveEntry } from '../../data/money'
import type { MoneyCategory, MoneyEntry, MoneyKind } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { formatMoney, formatSigned, parseCents } from '../../domain/money'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { openPicker } from '../../ui/openPicker'
import { withUndo } from '../../ui/toast'
import { CategoryTiles } from '../../ui/CategoryTiles'
import { kindNames, KINDS } from './kinds'

/** Postojeći unos ili vrsta novog. */
export type EntryTarget = MoneyEntry | Pick<MoneyEntry, 'kind'>

interface Props {
  target: EntryTarget | undefined
  categories: MoneyCategory[]
  today: DateStr
  onClose: () => void
  /** Javlja datum spremljenog unosa. */
  onSaved: (date: DateStr) => void
}

export function EntryDialog({ target, ...props }: Props) {
  const [kind, setKind] = useState<MoneyKind>()
  const shown = kind ?? target?.kind ?? 'expense'
  const close = () => { setKind(undefined); props.onClose() }
  const isNew = !target || !('id' in target)
  const title = isNew ? (shown === 'expense' ? 'Novi trošak' : 'Novi prihod') : shown === 'expense' ? 'Uredi trošak' : 'Uredi prihod'
  return (
    <Dialog open={!!target} title={title} onClose={close}>
      {target && <EntryForm {...props} target={target} kind={shown} onKind={setKind} onClose={close} />}
    </Dialog>
  )
}

interface FormProps extends Props {
  target: EntryTarget
  kind: MoneyKind
  onKind: (kind: MoneyKind) => void
}

function EntryForm({ target, categories, today, kind, onKind, onClose, onSaved }: FormProps) {
  const entry = 'id' in target ? target : undefined
  const [amount, setAmount] = useState(entry ? formatMoney(entry.amountCents).slice(0, -2) : '')
  const [categoryId, setCategoryId] = useState(entry?.categoryId)
  const [date, setDate] = useState(entry?.date ?? today)
  const [note, setNote] = useState(entry?.note ?? '')
  const [error, setError] = useState<{ field: 'amount' | 'category'; text: string }>()
  const [busy, setBusy] = useState(false)
  const amountInput = useRef<HTMLInputElement>(null)
  const offered = categories.filter((c) => c.kind === kind)
  const { one } = kindNames(kind)

  async function save() {
    const amountCents = parseCents(amount)
    if (!amountCents) {
      amountInput.current!.focus()
      return setError({ field: 'amount', text: 'Upiši iznos veći od nule, s najviše dvije decimale.' })
    }
    // Nakon promjene vrste stara kategorija više nije među ponuđenima.
    if (!categoryId || !offered.some((c) => c.id === categoryId)) return setError({ field: 'category', text: 'Odaberi kategoriju.' })
    setBusy(true)
    const work = saveEntry(entry?.id, { kind, amountCents, date, categoryId, note: note.trim() || undefined })
    const message = entry ? 'Promjena je spremljena' : `${one} je spremljen: ${formatSigned(kind === 'income' ? amountCents : -amountCents)}`
    if (!(await withUndo(work, (undo) => undo, () => message))) return setBusy(false)
    onClose()
    onSaved(date)
  }

  async function remove() {
    if (await withUndo(deleteEntry(entry!.id), (undo) => undo, () => `${kindNames(entry!.kind).one} je obrisan`)) onClose()
  }

  return (
    <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <Choices
        legend="Vrsta"
        name="vrsta"
        choices={KINDS.map((k) => ({ value: k.kind, content: k.one }))}
        value={kind}
        onChange={(next) => { onKind(next); setError(undefined) }}
      />
      <div className="money-amount">
        <span aria-hidden="true">{kind === 'income' ? '+' : '−'}</span>
        <input
          ref={amountInput}
          data-autofocus={entry ? undefined : true}
          aria-label="Iznos u eurima"
          aria-invalid={error?.field === 'amount'}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={amount}
          onChange={(e) => { setAmount(e.target.value); setError(undefined) }}
        />
        <span aria-hidden="true">€</span>
      </div>
      <CategoryTiles
        legend="Kategorija"
        categories={offered}
        value={categoryId}
        onChange={(id) => {
          setCategoryId(id)
          setError(undefined)
          // Tipkovnica iPada inače ostaje otvorena preko gumba "Spremi".
          amountInput.current!.blur()
        }}
      />
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Datum">
          {(id) => <input id={id} type="date" required className={inputClass} value={date} onClick={openPicker} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <Field label="Bilješka (neobavezno)">
          {(id) => <input id={id} className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" />}
        </Field>
      </div>
      {error && <p role="alert" className="font-medium">{error.text}</p>}
      <DialogActions submit="Spremi" onCancel={onClose} undoable onDelete={entry && (() => void remove())} />
    </form>
  )
}
