import type { Debt, Repayment } from '../data/types'

export interface DebtState extends Debt {
  /** Povrati, najnoviji prvi. */
  repayments: Repayment[]
  repaid: number
  /** Koliko još nedostaje; nikad ispod nule. */
  left: number
}

/** Dugovi s povratima. Povrat bez duga, npr. dok drugi uređaj još šalje, ne računa se. */
export function debtStates(debts: Debt[], repayments: Repayment[]): DebtState[] {
  return debts.map((debt) => {
    const own = repayments.filter((r) => r.debtId === debt.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    const repaid = own.reduce((sum, r) => sum + r.amountCents, 0)
    return { ...debt, repayments: own, repaid, left: Math.max(0, debt.amountCents - repaid) }
  })
}

/** Nevraćeni: s najbližim rokom prvi, zatim bez roka, od najstarijeg. */
export const openDebts = (debts: Debt[], repayments: Repayment[]): DebtState[] =>
  debtStates(debts, repayments).filter((d) => d.left > 0)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.date.localeCompare(b.date) || a.createdAt - b.createdAt)

/** Vraćeni u cijelosti, zadnji prvi. */
export const settledDebts = (debts: Debt[], repayments: Repayment[]): DebtState[] =>
  debtStates(debts, repayments).filter((d) => !d.left).sort((a, b) => b.repayments[0].date.localeCompare(a.repayments[0].date) || b.repayments[0].createdAt - a.repayments[0].createdAt)
