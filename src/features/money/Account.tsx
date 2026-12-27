import { useRef, useState } from 'react'
import { removeAccount, saveAccount } from '../../data/money'
import type { DateStr } from '../../domain/dates'
import { formatMoney, hasMinus, parseSignedCents, toggleMinus } from '../../domain/money'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { withUndo } from '../../ui/toast'

interface Props {
  /** Današnje stanje, ili ništa ako nije upisano. */
  cents: number | undefined
  today: DateStr
}

/** Stanje na računu na vrhu Novca, isto u svakom mjesecu. */
export function Account({ cents, today }: Props) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      {cents === undefined ? (
        <Button className="self-start px-3.5 text-[15px]" onClick={() => setOpen(true)}>Upiši stanje računa</Button>
      ) : (
        <button
          type="button"
          className="glass-still flex min-h-14 flex-wrap items-center gap-x-3 px-5 py-2 text-left active:bg-active"
          onClick={() => setOpen(true)}
        >
          <span className="text-[15px] text-muted">Na računu</span>{' '}
          <span className="text-[24px] font-semibold tracking-[-.02em] whitespace-nowrap tabular-nums">{formatMoney(cents)}</span>{' '}
          <span className="ml-auto text-[15px] font-[550] text-accent">Uskladi</span>
        </button>
      )}
      <Dialog open={open} title={cents === undefined ? 'Stanje računa' : 'Uskladi stanje računa'} onClose={close}>
        <AccountForm cents={cents} today={today} onClose={close} />
      </Dialog>
    </>
  )
}

function AccountForm({ cents, today, onClose }: Props & { onClose: () => void }) {
  const [amount, setAmount] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const change = (text: string) => { setAmount(text); setError(false) }

  async function save() {
    const value = parseSignedCents(amount)
    if (value === undefined) {
      input.current!.focus()
      return setError(true)
    }
    setBusy(true)
    if (await withUndo(saveAccount(value, today), (undo) => undo, () => `Na računu je sada ${formatMoney(value)}`)) onClose()
    else setBusy(false)
  }

  async function remove() {
    if (await withUndo(removeAccount(), (undo) => undo, () => 'Stanje računa je uklonjeno')) onClose()
  }

  return (
    <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <p className="text-muted">
        {cents === undefined ? 'Koliko je sada na računu?' : `U planeru sada piše ${formatMoney(cents)}. Koliko je stvarno na računu?`}
        {' '}Upis se ne računa kao prihod ni trošak.
      </p>
      <div className="money-amount">
        {/* Brojčana tipkovnica na nekim uređajima nema minus. */}
        <Button
          variant="plain"
          aria-label="Iznos je u minusu"
          aria-pressed={hasMinus(amount)}
          className="text-muted active:bg-active"
          onClick={() => { change(toggleMinus(amount)); input.current!.focus() }}
        >
          ±
        </Button>
        <input
          ref={input}
          data-autofocus
          aria-label="Stanje računa u eurima"
          aria-invalid={error}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={amount}
          onChange={(e) => change(e.target.value)}
        />
        <span aria-hidden="true">€</span>
      </div>
      {error && <p role="alert" className="font-medium">Upiši iznos s najviše dvije decimale. Može biti i nula ili u minusu.</p>}
      <DialogActions submit="Spremi" onCancel={onClose} undoable deleteLabel="Ukloni" onDelete={cents === undefined ? undefined : () => void remove()} />
    </form>
  )
}
