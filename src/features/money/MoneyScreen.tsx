import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useLatest } from '../../data/live'
import { useMoney } from '../../data/money'
import type { MoneyCategory, MoneyEntry, MoneyKind } from '../../data/types'
import { addDays, addMonths, formatDay, formatMonth, isMonthStr, type DateStr } from '../../domain/dates'
import { formatShare, groupByDay, sumMonth, type MonthTotals } from '../../domain/ledger'
import { formatMoney, formatSigned } from '../../domain/money'
import { Button } from '../../ui/Button'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { useToday } from '../../ui/useToday'
import { Account } from './Account'
import { CategoriesDialog } from './CategoriesDialog'
import { EntryDialog, type EntryTarget } from './EntryDialog'
import { kindNames, KINDS } from './kinds'
import { Purse } from './Purse'

type CategoryOf = (id: string) => Pick<MoneyCategory, 'name' | 'icon' | 'shade'>

/** Prihodi i troškovi jednog mjeseca. */
export function MoneyScreen() {
  const { month } = useParams()
  const today = useToday()
  const current = today.slice(0, 7)
  const valid = isMonthStr(month)
  const data = useLatest(useMoney(valid ? month : current, today))
  const navigate = useNavigate()
  const [target, setTarget] = useState<EntryTarget>()
  const [editing, setEditing] = useState(false)
  if (!valid) return <Navigate to={`/novac/${current}`} replace />
  if (!data) return <ScreenHeader title="Novac" />

  const { entries, categories, empty, account } = data
  const add = (kind: MoneyKind) => setTarget({ kind })
  // Kategorija nedostaje samo ako je takva bila već u uvezenoj kopiji.
  const category: CategoryOf = (id) => categories.find((c) => c.id === id) ?? { name: 'Bez kategorije', icon: 'dots', shade: 6 }
  const totals = sumMonth(entries)
  const buttons = (
    <div className="flex gap-2">
      {KINDS.map(({ kind, one }) => (
        <Button
          key={kind}
          variant={kind === 'expense' ? 'primary' : 'quiet'}
          aria-label={`Dodaj ${one.toLowerCase()}`}
          className="grid-flow-col gap-[7px] px-3.5 text-[15px]"
          onClick={() => add(kind)}
        >
          <Icon name="plus" className={`size-[18px] ${kind === 'expense' ? '' : 'text-accent'}`} />{one}
        </Button>
      ))}
    </div>
  )

  return (
    <>
      <header className="flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <h1 className="text-[31px] tracking-[-.022em]">Novac</h1>
        {empty ? <Button className="px-3.5 text-[15px]" onClick={() => setEditing(true)}>Kategorije</Button> : buttons}
      </header>
      <Account cents={account} today={today} />
      {empty ? (
        <GlassCard className="grid flex-1 content-center justify-items-center gap-3 px-6 py-10 text-center">
          <Purse />
          <h2 className="text-[23px]">Ovdje počinje pregled mjeseca</h2>
          <p className="max-w-[400px] text-muted">Upiši prvi trošak ili prihod. Zbrojevi i pregled po kategorijama slažu se sami.</p>
          <div className="mt-1.5">{buttons}</div>
        </GlassCard>
      ) : (
        <div className="money">
          <Overview month={data.month} open={month} current={current} totals={totals} />
          <Spending totals={totals} category={category} onEdit={() => setEditing(true)} />
          <Entries entries={entries} category={category} today={today} onOpen={setTarget} onAdd={() => add('expense')} />
        </div>
      )}
      <EntryDialog
        target={target}
        categories={categories}
        today={today}
        onClose={() => setTarget(undefined)}
        // Unos s datumom u drugom mjesecu otvara taj mjesec, da se odmah vidi.
        onSaved={(date) => { if (date.slice(0, 7) !== month) navigate(`/novac/${date.slice(0, 7)}`) }}
      />
      <CategoriesDialog open={editing} categories={categories} onClose={() => setEditing(false)} />
    </>
  )
}

const arrow = 'grid size-11 flex-none place-items-center rounded-button text-accent active:bg-active'

interface OverviewProps {
  month: string
  /** Mjesec iz adrese. Dok se učitava, prikazan je prethodni, ali strelice već računaju od ovoga. */
  open: string
  current: string
  totals: MonthTotals
}

function Overview({ month, open, current, totals: { income, expense, left } }: OverviewProps) {
  const amounts = [['Preostalo', formatMoney(left)], ['Primljeno', formatSigned(income)], ['Potrošeno', formatSigned(-expense)]]
  return (
    <GlassCard aria-label="Pregled mjeseca" className="money-overview">
      <div className="-mx-2.5 mb-2 flex min-h-11 items-center gap-1.5">
        <Link to={`/novac/${addMonths(open, -1)}`} aria-label="Prethodni mjesec" className={arrow}><Icon name="left" /></Link>
        <h2 aria-live="polite" className="min-w-40 text-center text-[19px]">{formatMonth(month)}</h2>
        <Link to={`/novac/${addMonths(open, 1)}`} aria-label="Sljedeći mjesec" className={arrow}><Icon name="right" /></Link>
        {open !== current && (
          <Link to={`/novac/${current}`} className="mr-2.5 ml-auto grid min-h-11 place-items-center rounded-button bg-fill px-3.5 text-[15px] font-[550] shadow-hairline active:bg-active">
            Ovaj mjesec
          </Link>
        )}
      </div>
      <dl className="money-totals">
        {amounts.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd className={amount.length > 13 ? 'is-long' : ''}>{amount}</dd></div>)}
      </dl>
      {income > 0 && (
        <div aria-hidden="true" className="mt-4 h-2 overflow-hidden rounded-icon bg-active">
          <span className="block h-full rounded-icon bg-accent" style={{ width: `${Math.min(100, (expense / income) * 100)}%` }} />
        </div>
      )}
      {left < 0 ? <p className="mt-2 text-[15px] text-muted">Potrošeno je {formatMoney(-left)} više nego što je primljeno.</p>
        : expense > 0 && <p className="mt-2 text-[15px] text-muted">Potrošeno je {formatShare(expense, income)} primljenog.</p>}
    </GlassCard>
  )
}

function Spending({ totals: { spending, expense }, category, onEdit }: { totals: MonthTotals; category: CategoryOf; onEdit: () => void }) {
  return (
    <GlassCard aria-labelledby="na-sto" className="money-spending">
      <div className="flex min-h-11 items-center justify-between gap-2 px-0.5">
        <h2 id="na-sto" className="text-[20px]">Na što</h2>
        <Button variant="plain" className="grid-flow-col gap-[5px] px-1.5 text-[15px] active:bg-active" onClick={onEdit}>
          <Icon name="pen" className="size-[18px] text-accent" />Kategorije
        </Button>
      </div>
      {spending.length ? (
        <ul>
          {spending.map(({ categoryId, cents }) => {
            const { name, icon, shade } = category(categoryId)
            return (
              <li key={categoryId} className="money-row py-2">
                <CategoryIcon icon={icon} shade={shade} />
                <span className="leading-tight font-[550] wrap-anywhere">{name}</span>
                <span className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(cents)}</span>
                <span className="money-share">
                  <span aria-hidden="true"><i style={{ width: `${(cents / expense) * 100}%`, background: `var(--n${shade})` }} /></span>
                  <small>{formatShare(cents, expense)}</small>
                </span>
              </li>
            )
          })}
        </ul>
      ) : <p className="px-0.5 pb-2.5 text-[15px] text-muted">Nema troškova u ovom mjesecu.</p>}
    </GlassCard>
  )
}

interface EntriesProps {
  entries: MoneyEntry[]
  category: CategoryOf
  today: DateStr
  onOpen: (entry: MoneyEntry) => void
  onAdd: () => void
}

function Entries({ entries, category, today, onOpen, onAdd }: EntriesProps) {
  const dayName = (date: DateStr) => (date === today ? 'Danas' : date === addDays(today, -1) ? 'Jučer' : formatDay(date))
  return (
    <GlassCard aria-labelledby="unosi" className="money-entries">
      <h2 id="unosi" className="flex min-h-11 items-center px-0.5 text-[20px]">Unosi</h2>
      {entries.length ? groupByDay(entries).map(({ date, entries: list }) => (
        <div key={date} className="mb-2">
          <h3 className="px-0.5 pt-1 text-[14px] font-[550] tracking-normal text-muted">{dayName(date)}</h3>
          <ul className="divide-y divide-hair">
            {list.map((entry) => {
              const { name, icon, shade } = category(entry.categoryId)
              const income = entry.kind === 'income'
              const amount = formatSigned(income ? entry.amountCents : -entry.amountCents)
              const detail = [income && 'Prihod', entry.note].filter(Boolean).join(' · ')
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    aria-label={[`Uredi ${kindNames(entry.kind).one.toLowerCase()}: ${name}`, entry.note, amount].filter(Boolean).join(', ')}
                    className="money-row min-h-[54px] w-full rounded-button py-1.5 text-left active:bg-active"
                    onClick={() => onOpen(entry)}
                  >
                    <CategoryIcon icon={icon} shade={shade} />
                    <span className="min-w-0 leading-tight wrap-anywhere">
                      <span className="block font-[550]">{name}</span>
                      {detail && <span className="block text-[14px] text-muted">{detail}</span>}
                    </span>
                    <span className={`font-semibold whitespace-nowrap tabular-nums ${income ? 'text-accent' : ''}`}>{amount}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )) : (
        <button
          type="button"
          onClick={onAdd}
          className="mb-2 flex min-h-[76px] w-full items-center gap-3 rounded-group bg-fill py-2 pr-[18px] pl-3.5 text-left shadow-hairline active:bg-active"
        >
          <span className="grid size-10 flex-none place-items-center rounded-button bg-accent text-on-accent"><Icon name="wallet" /></span>
          <span className="flex-1">
            <span className="block text-[17px] font-semibold">Mjesec još nema unosa</span>
            <span className="block text-[14px] text-muted">Dodaj trošak</span>
          </span>
          <Icon name="plus" className="size-[22px] text-accent" />
        </button>
      )}
    </GlassCard>
  )
}
