import { useRef, useState } from 'react'
import { addRepayment, deleteDebt, saveDebt } from '../../data/money'
import type { Debt, MoneyCategory, PlaceId } from '../../data/types'
import { formatFull, formatShort, type DateStr } from '../../domain/dates'
import type { DebtState } from '../../domain/debts'
import { formatMoney, parseCents } from '../../domain/money'
import { placeName } from '../../domain/places'
import { Button } from '../../ui/Button'
import { CategoryTiles } from '../../ui/CategoryTiles'
import { Choices } from '../../ui/Choices'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { OptionalField } from '../../ui/OptionalField'
import { withUndo } from '../../ui/toast'
import { DIRECTIONS, undoRepayment } from './Debts'
import { AMOUNT_ERROR, AmountField, DateField, NoteField, placeOrNone, PlaceOrNoneChoice, Problem, typedAmount, type PlaceOrNone } from './fields'

interface FormProps {
  debt?: DebtState
  places: PlaceId[]
  today: DateStr
  onCancel: () => void
  onClose: () => void
}

export function DebtForm({ debt, places, today, onCancel, onClose }: FormProps) {
  const [direction, setDirection] = useState<Debt['direction']>(debt?.direction ?? 'owe')
  const [person, setPerson] = useState(debt?.person ?? '')
  const [amount, setAmount] = useState(debt ? typedAmount(debt.amountCents) : '')
  const [date, setDate] = useState(debt?.date ?? today)
  const [dueDate, setDueDate] = useState(debt?.dueDate ?? '')
  const [note, setNote] = useState(debt?.note ?? '')
  const [place, setPlace] = useState<PlaceOrNone>(debt?.place ?? 'none')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const repaid = debt?.repaid ?? 0
  /** Brisanje bi promijenilo i stanje ili pregled. */
  const effects = !!debt && (!!debt.place || debt.repayments.some((r) => r.place || r.categoryId))

  async function save() {
    const amountCents = parseCents(amount)
    if (!amountCents) {
      input.current!.focus()
      return setError(AMOUNT_ERROR)
    }
    if (amountCents < repaid) return setError(`Već je vraćeno ${formatMoney(repaid)}, pa dug ne može biti manji.`)
    if (dueDate && dueDate < date) return setError('Rok ne može biti prije datuma duga.')
    setBusy(true)
    const work = saveDebt(debt?.id, { direction, person, amountCents, date, dueDate: dueDate || undefined, note: note.trim(), place: placeOrNone(place) })
    if (await withUndo(work, (undo) => undo, () => (debt ? 'Promjena je spremljena' : `Dug je upisan: ${formatMoney(amountCents)}`))) onClose()
    else setBusy(false)
  }

  async function remove() {
    if (await withUndo(deleteDebt(debt!.id), (undo) => undo, () => 'Dug je obrisan')) onClose()
  }

  return (
    <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      {/* Nakon povrata bi drugi smjer preokrenuo i njih. */}
      {!repaid && <Choices legend="Vrsta" name="smjer" even choices={DIRECTIONS.map((d) => ({ value: d.direction, content: d.name }))} value={direction} onChange={setDirection} />}
      <AmountField input={input} label="Iznos duga u eurima" value={amount} invalid={error === AMOUNT_ERROR} focused={!debt} onChange={(v) => { setAmount(v); setError(undefined) }} />
      <Field label={direction === 'owe' ? 'Kome dugujem' : 'Tko mi duguje'}>
        {(id) => <input id={id} className={inputClass} value={person} onChange={(e) => setPerson(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" autoCapitalize="words" />}
      </Field>
      <div className="grid grid-cols-2 gap-2.5">
        <DateField value={date} onChange={(v) => { setDate(v); setError(undefined) }} />
        <OptionalField label="Rok (neobavezno)" clearLabel="Ukloni rok" type="date" value={dueDate} onChange={(v) => { setDueDate(v); setError(undefined) }} />
      </div>
      <NoteField value={note} onChange={setNote} />
      <PlaceOrNoneChoice legend={direction === 'owe' ? 'Na koje je mjesto novac stigao?' : 'S kojeg je mjesta novac otišao?'} places={places} value={place} onChange={setPlace} />
      {effects && <p className="text-[14px] text-muted">Brisanje duga poništava i njegove promjene stanja te povrate upisane kao trošak ili prihod.</p>}
      <Problem>{error}</Problem>
      <DialogActions submit="Spremi" onCancel={onCancel} undoable={!effects} onDelete={debt && (() => void remove())} />
    </form>
  )
}

interface ViewProps {
  debt: DebtState
  today: DateStr
  onEdit: () => void
  onRepay: () => void
  onClose: () => void
}

export function DebtView({ debt, today, onEdit, onRepay, onClose }: ViewProps) {
  const { direction, amountCents, date, dueDate, note, place, repayments, repaid, left } = debt
  const facts = [
    ['Dug', formatMoney(amountCents)], ['Datum', formatFull(date)],
    dueDate && ['Rok', dueDate < today && left ? `${formatFull(dueDate)}, rok je prošao` : formatFull(dueDate)],
    note && ['Bilješka', note], place && [direction === 'owe' ? 'Stiglo na' : 'Otišlo s', placeName(place)],
  ].filter((f) => Array.isArray(f))
  return (
    <div className="grid gap-4">
      <p>
        <span className="block text-[15px] text-muted">{left ? 'Preostalo' : 'Vraćeno u cijelosti'}</span>{' '}
        <span className="text-[34px] leading-tight font-semibold tracking-[-.02em] tabular-nums">{formatMoney(left || amountCents)}</span>
      </p>
      {/* Moguće samo kad je povrat upisan na oba uređaja bez mreže. */}
      {repaid > amountCents && <p>Upisano je {formatMoney(repaid - amountCents)} više nego što je dug. Ako je povrat upisan dvaput, jedan poništi.</p>}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {facts.map(([label, value]) => <div key={label} className="contents"><dt className="text-muted">{label}</dt><dd className="wrap-anywhere">{value}</dd></div>)}
      </dl>
      {repayments.length > 0 && (
        <section aria-label="Povrati">
          <h3 className="text-[17px]">Povrati</h3>
          <ul className="divide-y divide-hair">
            {repayments.map((r) => (
              <li key={r.id} className="flex min-h-[52px] items-center gap-2">
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-[550] tabular-nums">{formatMoney(r.amountCents)}</span>
                  <span className="block text-[14px] text-muted">
                    {[formatShort(r.date, today), r.place ? placeName(r.place) : 'stanje nije mijenjano', r.categoryId && (direction === 'owe' ? 'trošak' : 'prihod')].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {/* Dijalog se zatvara, da se u poruci može dodirnuti "Poništi". */}
                <Button
                  variant="plain" aria-label={`Poništi povrat ${formatMoney(r.amountCents)}`} className="grid-flow-col gap-1.5 px-2 text-[15px] active:bg-active"
                  onClick={() => void undoRepayment(r).then((done) => { if (done) onClose() })}
                >
                  <Icon name="undo" className="size-[18px] text-accent" />Poništi
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="dialog-actions mt-1 flex flex-wrap justify-end gap-2">
        <Button className="mr-auto grid-flow-col gap-[7px] pr-3.5 pl-[11px]" onClick={onEdit}><Icon name="pen" className="size-[18px] text-accent" />Uredi</Button>
        <Button variant="plain" className="px-3" onClick={onClose}>Zatvori</Button>
        {left > 0 && <Button variant="primary" className="px-[18px]" onClick={onRepay}>Vraćeno</Button>}
      </div>
    </div>
  )
}

interface RepayProps {
  debt: DebtState
  places: PlaceId[]
  categories: MoneyCategory[]
  today: DateStr
  onCancel: () => void
  onClose: () => void
}

export function RepayForm({ debt, places, categories, today, onCancel, onClose }: RepayProps) {
  const { left, person } = debt
  const owe = debt.direction === 'owe'
  const what = owe ? 'trošak' : 'prihod'
  const [amount, setAmount] = useState(typedAmount(left))
  const [place, setPlace] = useState<PlaceOrNone>()
  const [date, setDate] = useState(today)
  const [listed, setListed] = useState<'no' | 'yes'>('no')
  const [categoryId, setCategoryId] = useState<string>()
  const [error, setError] = useState<{ amount?: boolean; text: string }>()
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const clear = () => setError(undefined)

  async function save() {
    const amountCents = parseCents(amount)
    if (!amountCents || amountCents > left) {
      input.current!.focus()
      return setError({ amount: true, text: amountCents ? `Preostalo je ${formatMoney(left)}, pa povrat ne može biti veći.` : AMOUNT_ERROR })
    }
    if (!place) return setError({ text: 'Odaberi mjesto ili „Ne mijenjaj stanje“.' })
    if (listed === 'yes' && !categoryId) return setError({ text: 'Odaberi kategoriju.' })
    setBusy(true)
    const work = addRepayment(debt.id, { amountCents, date, place: placeOrNone(place), categoryId: listed === 'yes' ? categoryId : undefined })
    const message = amountCents === left ? 'Dug je vraćen u cijelosti' : `Vraćeno ${formatMoney(amountCents)}, ostaje ${formatMoney(left - amountCents)}`
    if (await withUndo(work, (undo) => undo, () => message)) onClose()
    else setBusy(false)
  }

  return (
    <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <p className="text-muted wrap-anywhere">{person}, preostalo {formatMoney(left)}. Za djelomičan povrat upiši manji iznos.</p>
      <AmountField input={input} label="Vraćeni iznos u eurima" value={amount} invalid={!!error?.amount} onChange={(v) => { setAmount(v); clear() }} />
      <PlaceOrNoneChoice legend={owe ? 'S kojeg je mjesta novac otišao?' : 'Na koje je mjesto novac stigao?'} places={places} value={place} onChange={(v) => { setPlace(v); clear() }} />
      <DateField value={date} onChange={setDate} />
      <Choices
        legend={`Upiši i kao ${what}?`} name="upis" even value={listed} onChange={(v) => { setListed(v); clear() }}
        choices={[{ value: 'no', content: 'Ne' }, { value: 'yes', content: `Da, kao ${what}` }]}
      />
      {listed === 'yes' && (
        <CategoryTiles legend="Kategorija" categories={categories.filter((c) => c.kind === (owe ? 'expense' : 'income'))} value={categoryId} onChange={(id) => { setCategoryId(id); clear() }} />
      )}
      <Problem>{error?.text}</Problem>
      <DialogActions submit="Spremi povrat" onCancel={onCancel} />
    </form>
  )
}
