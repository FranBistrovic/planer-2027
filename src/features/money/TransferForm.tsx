import { useRef, useState } from 'react'
import { deleteTransfer, saveTransfer } from '../../data/money'
import type { MoneyTransfer, PlaceId } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { formatMoney, parseCents } from '../../domain/money'
import { placeName } from '../../domain/places'
import { DialogActions } from '../../ui/DialogActions'
import { withUndo } from '../../ui/toast'
import { AMOUNT_ERROR, AmountField, DateField, NoteField, PlaceChoice, Problem, typedAmount } from './fields'

interface Props {
  transfer?: MoneyTransfer
  places: PlaceId[]
  balances: Partial<Record<PlaceId, number>>
  today: DateStr
  onClose: () => void
  onSaved: (date: DateStr) => void
}

export function TransferForm({ transfer, places, balances, today, onClose, onSaved }: Props) {
  const [amount, setAmount] = useState(transfer ? typedAmount(transfer.amountCents) : '')
  const [from, setFrom] = useState<PlaceId>(transfer?.from ?? places.find((id) => balances[id] !== undefined) ?? 'account')
  const [to, setTo] = useState<PlaceId>(transfer?.to ?? (from === 'wallet' ? 'account' : 'wallet'))
  const [date, setDate] = useState(transfer?.date ?? today)
  const [note, setNote] = useState(transfer?.note ?? '')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  async function save() {
    const amountCents = parseCents(amount)
    if (!amountCents) {
      input.current!.focus()
      return setError(AMOUNT_ERROR)
    }
    if (balances[from] === undefined) return setError(`Najprije upiši stanje mjesta ${placeName(from)}.`)
    setBusy(true)
    const message = transfer ? 'Promjena je spremljena' : `Premješteno: ${formatMoney(amountCents)}, ${placeName(from)} → ${placeName(to)}`
    if (!(await withUndo(saveTransfer(transfer?.id, { from, to, amountCents, date, note: note.trim() }, today), (undo) => undo, () => message))) return setBusy(false)
    onClose()
    onSaved(date)
  }

  async function remove() {
    if (await withUndo(deleteTransfer(transfer!.id), (undo) => undo, () => 'Premještanje je obrisano')) onClose()
  }

  // Isto mjesto ne može biti na obje strane, pa se strane zamijene.
  const pickFrom = (place: PlaceId) => { if (place === to) setTo(from); setFrom(place); setError(undefined) }
  const pickTo = (place: PlaceId) => { if (place === from) setFrom(to); setTo(place); setError(undefined) }

  return (
    <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <AmountField input={input} label="Iznos u eurima" value={amount} invalid={error === AMOUNT_ERROR} focused={!transfer} onChange={(v) => { setAmount(v); setError(undefined) }} />
      <PlaceChoice legend="S mjesta" name="s-mjesta" places={places} value={from} onChange={pickFrom} />
      <PlaceChoice legend="Na mjesto" name="na-mjesto" places={places} value={to} onChange={pickTo} />
      <div className="grid grid-cols-2 gap-2.5">
        <DateField value={date} onChange={setDate} />
        <NoteField value={note} onChange={setNote} />
      </div>
      <p className="text-[15px] text-muted">Nije ni prihod ni trošak. Ukupno ostaje isto.</p>
      <Problem>{error}</Problem>
      <DialogActions submit={transfer ? 'Spremi' : 'Premjesti'} onCancel={onClose} undoable onDelete={transfer && (() => void remove())} />
    </form>
  )
}
