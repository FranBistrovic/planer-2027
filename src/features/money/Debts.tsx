import { deleteRepayment } from '../../data/money'
import type { Debt, Repayment } from '../../data/types'
import { formatShort, type DateStr } from '../../domain/dates'
import { dueText } from '../../domain/deals'
import { openDebts, settledDebts } from '../../domain/debts'
import { formatMoney } from '../../domain/money'
import { Button } from '../../ui/Button'
import { Fold } from '../../ui/Fold'
import { Icon } from '../../ui/icons'
import { withUndo } from '../../ui/toast'

export const DIRECTIONS: { direction: Debt['direction']; name: string; none: string }[] = [
  { direction: 'owe', name: 'Dugujem', none: 'Nikome ništa.' },
  { direction: 'lent', name: 'Duguju mi', none: 'Nitko ništa.' },
]
export const debtTitle = ({ direction, person }: Pick<Debt, 'direction' | 'person'>) => `${direction === 'owe' ? 'Dugujem' : 'Duguje mi'}: ${person}`

/** Vraća i stanje i pregled, uz "Poništi". */
export const undoRepayment = ({ id, amountCents }: Repayment) =>
  withUndo(deleteRepayment(id), (undo) => undo, () => `Povrat od ${formatMoney(amountCents)} je poništen`)

interface Props {
  debts: Debt[]
  repayments: Repayment[]
  today: DateStr
  onAdd: () => void
  onOpen: (id: string) => void
}

/** Dva popisa, svaki sa svojim zbrojem. Ne ulaze u Ukupno i ne oduzimaju se jedan od drugoga. */
export function Debts({ debts, repayments, today, onAdd, onOpen }: Props) {
  const open = openDebts(debts, repayments)
  const settled = settledDebts(debts, repayments)
  return (
    <section aria-labelledby="dugovi" className="money-debts glass-still">
      <div className="flex min-h-11 items-center justify-between gap-2 px-1.5">
        <h2 id="dugovi" className="text-[20px]">Dugovi</h2>
        <Button variant="plain" aria-label="Dodaj dug" className="grid-flow-col gap-[5px] px-1.5 text-[15px] active:bg-active" onClick={onAdd}>
          <Icon name="plus" className="size-[18px] text-accent" />Dug
        </Button>
      </div>
      {DIRECTIONS.map(({ direction, name, none }) => {
        const list = open.filter((d) => d.direction === direction)
        return (
          <section key={direction} aria-label={name} className="border-t border-hair pt-2 pb-1.5">
            <h3 className="flex items-baseline justify-between gap-2 px-1.5 text-[16px]">
              {name}<span className="whitespace-nowrap tabular-nums">{formatMoney(list.reduce((sum, d) => sum + d.left, 0))}</span>
            </h3>
            {list.length ? (
              <ul>
                {list.map(({ id, person, date, dueDate, note, repaid, left }) => (
                  <li key={id}>
                    <button type="button" onClick={() => onOpen(id)} className="flex min-h-[52px] w-full items-center gap-2.5 rounded-button px-1.5 py-1.5 text-left leading-tight active:bg-active">
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        <span className="block font-[550]">{person}</span>{' '}
                        <span className="block text-[14px] text-muted">
                          {[dueDate && dueText(dueDate, today), repaid > 0 && `vraćeno ${formatMoney(repaid)}`, note].filter(Boolean).join(' · ') || formatShort(date, today)}
                        </span>
                      </span>{' '}
                      <span className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(left)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="px-1.5 pt-0.5 pb-1.5 text-[15px] text-muted">{none}</p>}
          </section>
        )
      })}
      {settled.length > 0 && (
        <div className="border-t border-hair pt-1">
          <Fold title="Vraćeno" count={settled.length}>
            <ul>
              {settled.map(({ id, person, direction, amountCents, repayments: [last] }) => (
                <li key={id} className="flex items-center gap-1">
                  <button type="button" onClick={() => onOpen(id)} className="min-h-[52px] min-w-0 flex-1 rounded-button px-1.5 py-1.5 text-left leading-tight active:bg-active">
                    <span className="block font-[550] wrap-anywhere">{person}, <span className="whitespace-nowrap">{formatMoney(amountCents)}</span></span>
                    <span className="block text-[14px] text-muted">{direction === 'owe' ? 'Vratila sam' : 'Vraćeno mi je'} {formatShort(last.date, today)}</span>
                  </button>
                  <Button variant="plain" aria-label={`Poništi povrat: ${person}`} className="px-2 text-accent active:bg-active" onClick={() => void undoRepayment(last)}><Icon name="undo" className="size-5" /></Button>
                </li>
              ))}
            </ul>
          </Fold>
        </div>
      )}
    </section>
  )
}
