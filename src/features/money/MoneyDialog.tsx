import type { Money } from '../../data/money'
import type { MoneyTransfer, PlaceId } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { debtStates } from '../../domain/debts'
import { placeName } from '../../domain/places'
import { Dialog } from '../../ui/Dialog'
import { BalanceForm } from './Balances'
import { DebtForm, DebtView, RepayForm } from './DebtForms'
import { debtTitle } from './Debts'
import { TransferForm } from './TransferForm'

export type MoneyTarget =
  | { type: 'place'; place: PlaceId }
  | { type: 'transfer'; transfer?: MoneyTransfer }
  /** Bez ID-a je novi dug. */
  | { type: 'debt-form'; id?: string }
  | { type: 'debt' | 'repay'; id: string }

interface Props {
  open: MoneyTarget | undefined
  data: Money
  balances: Partial<Record<PlaceId, number>>
  places: PlaceId[]
  today: DateStr
  onOpen: (target: MoneyTarget | undefined) => void
  /** Javlja datum premještanja. */
  onSaved: (date: DateStr) => void
}

/** Stanje mjesta, premještanje i dugovi. */
export function MoneyDialog({ open, data: { debts, repayments, categories }, balances, places, today, onOpen, onSaved }: Props) {
  const id = open && 'id' in open ? open.id : undefined
  const debt = id === undefined ? undefined : debtStates(debts.filter((d) => d.id === id), repayments)[0]
  // Dug je u međuvremenu mogao biti obrisan na drugom uređaju.
  const shown = id !== undefined && !debt ? undefined : open
  const close = () => onOpen(undefined)
  const back = () => onOpen(debt && { type: 'debt', id: debt.id })

  const title = !shown ? ''
    : shown.type === 'place' ? `${balances[shown.place] === undefined ? 'Stanje' : 'Uskladi stanje'}: ${placeName(shown.place)}`
      : shown.type === 'transfer' ? (shown.transfer ? 'Uredi premještanje' : 'Premjesti novac')
        : shown.type === 'debt-form' ? (debt ? 'Uredi dug' : 'Novi dug')
          : shown.type === 'repay' ? 'Vraćeno' : debtTitle(debt!)

  return (
    <Dialog open={!!shown} title={title} onClose={close}>
      {shown?.type === 'place' && <BalanceForm place={shown.place} cents={balances[shown.place]} today={today} onClose={close} />}
      {shown?.type === 'transfer' && <TransferForm transfer={shown.transfer} places={places} balances={balances} today={today} onClose={close} onSaved={onSaved} />}
      {shown?.type === 'debt-form' && <DebtForm debt={debt} places={places} today={today} onCancel={back} onClose={close} />}
      {shown?.type === 'debt' && debt && (
        <DebtView debt={debt} today={today} onEdit={() => onOpen({ type: 'debt-form', id: debt.id })} onRepay={() => onOpen({ type: 'repay', id: debt.id })} onClose={close} />
      )}
      {shown?.type === 'repay' && debt && <RepayForm debt={debt} places={places} categories={categories} today={today} onCancel={back} onClose={close} />}
    </Dialog>
  )
}
