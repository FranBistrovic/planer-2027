import { useRef, useState } from 'react'
import { removeBalance, saveBalance } from '../../data/money'
import type { PlaceId } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { formatMoney, hasMinus, parseSignedCents, toggleMinus } from '../../domain/money'
import { placeName, placeOf, totalOf } from '../../domain/places'
import { Button } from '../../ui/Button'
import { DialogActions } from '../../ui/DialogActions'
import { Icon } from '../../ui/icons'
import { withUndo } from '../../ui/toast'
import { usePhone } from '../../ui/usePhone'
import { AmountField, Problem } from './fields'

type BalanceMap = Partial<Record<PlaceId, number>>

/** Ukupno i stanje svakog mjesta na vrhu Novca, isto u svakom mjesecu. */
export function Balances({ balances, places, onPlace, onTransfer }: { balances: BalanceMap; places: PlaceId[]; onPlace: (place: PlaceId) => void; onTransfer: () => void }) {
  const total = totalOf(balances)
  const phone = usePhone()
  return (
    <section aria-label="Stanje" className="glass-still px-4 pt-2.5 pb-4">
      <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 px-1">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-[15px] text-muted">Ukupno</span>{' '}
          {total === undefined ? <span className="text-[15px]">još nije upisano</span>
            : <span className="text-[28px] font-semibold tracking-[-.025em] whitespace-nowrap tabular-nums">{formatMoney(total)}</span>}
        </p>
        {total !== undefined && <Button aria-label="Premjesti novac" className="px-3.5 text-[15px]" onClick={onTransfer}>{phone ? 'Premjesti' : 'Premjesti novac'}</Button>}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {places.map((id) => {
          const cents = balances[id]
          return (
            <button
              key={id}
              type="button"
              onClick={() => onPlace(id)}
              className="flex min-h-[62px] flex-[1_1_140px] items-center gap-2 rounded-group bg-fill px-3.5 py-2 text-left shadow-hairline active:bg-active"
            >
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[15px] text-muted">{placeName(id)}</span>{' '}
                {cents === undefined ? <span className="font-[550] text-accent">Upiši stanje</span>
                  : <span className="text-[19px] font-semibold whitespace-nowrap tabular-nums">{formatMoney(cents)}</span>}
              </span>
              {cents !== undefined && <Icon name="pen" className="size-[18px] text-accent" />}
            </button>
          )
        })}
        {!places.includes('other') && (
          <Button variant="plain" aria-label="Dodaj mjesto Ostalo" className="grid-flow-col gap-[5px] self-center px-2.5 text-[15px] active:bg-active" onClick={() => onPlace('other')}>
            <Icon name="plus" className="size-[18px] text-accent" />{placeName('other')}
          </Button>
        )}
      </div>
    </section>
  )
}

/** Upis ili usklađivanje stanja jednog mjesta. */
export function BalanceForm({ place, cents, today, onClose }: { place: PlaceId; cents: number | undefined; today: DateStr; onClose: () => void }) {
  const [amount, setAmount] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { name, at } = placeOf(place)
  const change = (text: string) => { setAmount(text); setError(false) }

  async function save() {
    const value = parseSignedCents(amount)
    if (value === undefined) {
      input.current!.focus()
      return setError(true)
    }
    setBusy(true)
    if (await withUndo(saveBalance(place, value, today), (undo) => undo, () => `${name}: sada je ${formatMoney(value)}`)) onClose()
    else setBusy(false)
  }

  async function remove() {
    if (await withUndo(removeBalance(place), (undo) => undo, () => `${name}: stanje je uklonjeno`)) onClose()
  }

  return (
    <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      <p className="text-muted">
        {cents === undefined ? `Koliko je sada ${at}?` : `U planeru sada piše ${formatMoney(cents)}. Koliko je stvarno ${at}?`}
        {' '}Upis se ne računa kao prihod ni trošak.
      </p>
      <AmountField input={input} label="Stanje u eurima" value={amount} invalid={error} focused onChange={change}>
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
      </AmountField>
      <Problem>{error ? 'Upiši iznos s najviše dvije decimale. Može biti i nula ili u minusu.' : undefined}</Problem>
      <DialogActions submit="Spremi" onCancel={onClose} undoable deleteLabel="Ukloni" onDelete={cents === undefined ? undefined : () => void remove()} />
    </form>
  )
}
