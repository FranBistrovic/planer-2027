import { useRef, useState } from 'react'
import type { PaidTrip, Wish } from '../../data/types'
import { setPaid } from '../../data/wishes'
import { formatAmount, parseCents } from '../../domain/money'
import { tripError } from '../../domain/wishes'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { OptionalField } from '../../ui/OptionalField'
import { withUndo } from '../../ui/toast'

interface Props {
  open: boolean
  wish: Wish
  onClose: () => void
}

/** Plaćena cijena i datumi putovanja. */
export function PaidDialog({ open, ...props }: Props) {
  return (
    <Dialog open={open} title="Uplaćeno putovanje" onClose={props.onClose}>
      <PaidForm {...props} />
    </Dialog>
  )
}

function PaidForm({ wish, onClose }: Omit<Props, 'open'>) {
  const { paid } = wish
  // Dok nije uplaćeno, nudi se cijena želje.
  const offered = paid ? paid.cents : wish.priceCents
  const [price, setPrice] = useState(offered === undefined ? '' : formatAmount(offered))
  const [arrival, setArrival] = useState(paid?.arrival ?? '')
  const [departure, setDeparture] = useState(paid?.departure ?? '')
  const [error, setError] = useState<{ field: 'price' | 'dates'; text: string }>()
  const [busy, setBusy] = useState(false)
  const priceInput = useRef<HTMLInputElement>(null)

  async function write(next: PaidTrip | undefined, message: string) {
    if (busy) return
    setBusy(true)
    if (await withUndo(setPaid(wish.id, next), (undo) => undo, () => message)) onClose()
    else setBusy(false)
  }

  function save() {
    const cents = price.trim() ? parseCents(price) : undefined
    if (price.trim() && cents === undefined) {
      priceInput.current!.focus()
      return setError({ field: 'price', text: 'Upiši cijenu kao broj, s najviše dvije decimale.' })
    }
    const next = { cents, arrival: arrival || undefined, departure: departure || undefined }
    const problem = tripError(next)
    if (problem) return setError({ field: 'dates', text: problem })
    void write(next, paid ? 'Uplata je izmijenjena' : 'Putovanje je uplaćeno')
  }

  const date = (set: (value: string) => void) => (value: string) => { setError(undefined); set(value) }
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
      <Field label="Plaćena cijena u € (neobavezno)">
        {(id) => (
          <input
            ref={priceInput}
            id={id}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={error?.field === 'price'}
            className={inputClass}
            value={price}
            onChange={(e) => { setPrice(e.target.value); setError(undefined) }}
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-2.5 *:min-w-0">
        <OptionalField label="Dolazak (neobavezno)" clearLabel="Ukloni datum dolaska" type="date" value={arrival} onChange={date(setArrival)} />
        <OptionalField label="Odlazak (neobavezno)" clearLabel="Ukloni datum odlaska" type="date" value={departure} onChange={date(setDeparture)} />
      </div>
      {error && <p role="alert" className="font-medium">{error.text}</p>}
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        undoable
        deleteLabel="Ukloni oznaku"
        onDelete={paid && (() => void write(undefined, 'Oznaka je uklonjena'))}
      />
    </form>
  )
}
