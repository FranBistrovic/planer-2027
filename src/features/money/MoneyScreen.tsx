import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMoney } from '../../data/money'
import type { MoneyCategory, MoneyKind, MoneyTransfer } from '../../data/types'
import { addDays, addMonths, formatDay, formatMonth, isMonthStr, type DateStr } from '../../domain/dates'
import { formatShare, groupByDay, inMonth, ledgerOf, sumMonth, type LedgerEntry, type MonthTotals } from '../../domain/ledger'
import { formatMoney, formatSigned } from '../../domain/money'
import { balancesOf, lastPlace, placeName, shownPlaces } from '../../domain/places'
import { Button } from '../../ui/Button'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { EmptyButton } from '../../ui/EmptyButton'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { useToday } from '../../ui/useToday'
import { Balances } from './Balances'
import { CategoriesDialog } from './CategoriesDialog'
import { MonthChart, YearChart } from './Charts'
import { Debts } from './Debts'
import { EntryDialog, type EntryTarget } from './EntryDialog'
import { kindNames, KINDS } from './kinds'
import { MoneyDialog, type MoneyTarget } from './MoneyDialog'
import { Purse } from './Purse'

type CategoryOf = (id: string) => Pick<MoneyCategory, 'name' | 'icon' | 'shade'>

/** Stanja, prihodi i troškovi jednog mjeseca, grafovi i dugovi. */
export function MoneyScreen() {
  const { month } = useParams()
  const [search] = useSearchParams()
  const today = useToday()
  const current = today.slice(0, 7)
  const data = useMoney()
  const navigate = useNavigate()
  const [target, setTarget] = useState<EntryTarget>()
  const [open, setOpen] = useState<MoneyTarget>()
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<{ month?: string; year: string }>()

  // Dug otvoren s Početne: adresa se zatim čisti, da ga povratak ne otvori ponovno.
  const linked = search.get('dug')
  const found = !!linked && !!data?.debts.some((d) => d.id === linked)
  useEffect(() => {
    if (!found || !isMonthStr(month)) return
    setOpen({ type: 'debt', id: linked })
    navigate(`/novac/${month}`, { replace: true })
  }, [found, linked, month, navigate])

  if (!isMonthStr(month)) return <Navigate to={{ pathname: `/novac/${current}`, search: search.size ? `?${search}` : '' }} replace />
  if (!data) return <ScreenHeader title="Novac" />

  const { entries, categories, transfers, debts, repayments } = data
  const ledger = ledgerOf(entries, debts, repayments)
  const balances = balancesOf(data, today)
  const places = shownPlaces(data)
  const totals = sumMonth(inMonth(ledger, month))
  const empty = !ledger.length && !transfers.length
  // Promjena mjeseca povlači i godinu grafa, a promjena godine ne dira mjesec.
  const year = picked?.month === month ? picked.year : month.slice(0, 4)
  const show = (next: string) => { if (next !== month) navigate(`/novac/${next}`) }
  const add = (kind: MoneyKind) => setTarget({ kind })
  // Kategorija nedostaje samo ako je takva bila već u uvezenoj kopiji.
  const category: CategoryOf = (id) => categories.find((c) => c.id === id) ?? { name: 'Bez kategorije', icon: 'dots', shade: 6 }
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
  const debtList = (
    <Debts debts={debts} repayments={repayments} today={today} onAdd={() => setOpen({ type: 'debt-form' })} onOpen={(id) => setOpen({ type: 'debt', id })} />
  )

  function openRow(row: Row) {
    if (row.transfer) return setOpen({ type: 'transfer', transfer: row.transfer })
    if (row.debtId) return setOpen({ type: 'debt', id: row.debtId })
    setTarget(entries.find((e) => e.id === row.id))
  }

  return (
    <>
      <header className="flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <h1 className="text-[31px] tracking-[-.022em]">Novac</h1>
        {empty ? <Button className="px-3.5 text-[15px]" onClick={() => setEditing(true)}>Kategorije</Button> : buttons}
      </header>
      <Balances balances={balances} places={places} onPlace={(place) => setOpen({ type: 'place', place })} onTransfer={() => setOpen({ type: 'transfer' })} />
      {empty ? (
        <>
          <GlassCard className="grid flex-1 content-center justify-items-center gap-3 px-6 py-10 text-center">
            <Purse />
            <h2 className="text-[23px]">Ovdje počinje pregled mjeseca</h2>
            <p className="max-w-[400px] text-muted">Upiši prvi trošak ili prihod. Zbrojevi, grafovi i pregled po kategorijama slažu se sami.</p>
            <div className="mt-1.5">{buttons}</div>
          </GlassCard>
          {debtList}
        </>
      ) : (
        <div className="money">
          <Overview month={month} current={current} totals={totals} />
          <MonthChart month={month} totals={totals} />
          <YearChart entries={ledger} month={month} year={year} today={today} onMonth={show} onYear={(next) => setPicked({ month, year: next })} />
          <Spending totals={totals} category={category} onEdit={() => setEditing(true)} />
          {debtList}
          <Entries key={month} entries={inMonth(ledger, month)} transfers={inMonth(transfers, month)} category={category} today={today} onOpen={openRow} onAdd={() => add('expense')} />
        </div>
      )}
      <EntryDialog
        target={target}
        categories={categories}
        places={places}
        lastPlace={lastPlace(entries)}
        today={today}
        onClose={() => setTarget(undefined)}
        // Unos s datumom u drugom mjesecu otvara taj mjesec, da se odmah vidi.
        onSaved={(date) => show(date.slice(0, 7))}
      />
      <MoneyDialog open={open} data={data} balances={balances} places={places} today={today} onOpen={setOpen} onSaved={(date) => show(date.slice(0, 7))} />
      <CategoriesDialog open={editing} categories={categories} onClose={() => setEditing(false)} />
    </>
  )
}

const arrow = 'grid size-11 flex-none place-items-center rounded-button text-accent active:bg-active'

interface OverviewProps {
  month: string
  current: string
  totals: MonthTotals
}

function Overview({ month, current, totals: { income, expense, left } }: OverviewProps) {
  const amounts = [['Preostalo', formatMoney(left)], ['Primljeno', formatSigned(income)], ['Potrošeno', formatSigned(-expense)]]
  return (
    <GlassCard aria-label="Pregled mjeseca" className="money-overview">
      <div className="-mx-2.5 mb-2 flex min-h-11 items-center gap-1.5">
        <Link to={`/novac/${addMonths(month, -1)}`} aria-label="Prethodni mjesec" className={arrow}><Icon name="left" /></Link>
        <h2 aria-live="polite" className="min-w-40 text-center text-[19px]">{formatMonth(month)}</h2>
        <Link to={`/novac/${addMonths(month, 1)}`} aria-label="Sljedeći mjesec" className={arrow}><Icon name="right" /></Link>
        {month !== current && (
          <Link to={`/novac/${current}`} className="mr-2.5 ml-auto grid min-h-11 place-items-center rounded-button bg-fill px-3.5 text-[15px] font-[550] shadow-hairline active:bg-active">
            Ovaj mjesec
          </Link>
        )}
      </div>
      <dl className="money-totals">
        {amounts.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd className={amount.length > 13 ? 'is-long' : ''}>{amount}</dd></div>)}
      </dl>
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

/** Unos, povrat duga ili premještanje. */
type Row = LedgerEntry & { transfer?: MoneyTransfer }

const FIRST = 8

interface EntriesProps {
  entries: LedgerEntry[]
  transfers: MoneyTransfer[]
  category: CategoryOf
  today: DateStr
  onOpen: (row: Row) => void
  onAdd: () => void
}

function Entries({ entries, transfers, category, today, onOpen, onAdd }: EntriesProps) {
  const [all, setAll] = useState(false)
  const dayName = (date: DateStr) => (date === today ? 'Danas' : date === addDays(today, -1) ? 'Jučer' : formatDay(date))
  const rows: Row[] = [...entries, ...transfers.map((transfer) => ({ ...transfer, kind: 'expense' as const, categoryId: '', transfer }))]
  const sorted = groupByDay(rows).flatMap((day) => day.entries)
  return (
    <GlassCard aria-labelledby="unosi" className="money-entries">
      <h2 id="unosi" className="flex min-h-11 items-center px-0.5 text-[20px]">Unosi</h2>
      {rows.length ? groupByDay(all ? rows : sorted.slice(0, FIRST)).map(({ date, entries: list }) => (
        <div key={date} className="mb-2">
          <h3 className="px-0.5 pt-1 text-[14px] font-[550] tracking-normal text-muted">{dayName(date)}</h3>
          <ul className="divide-y divide-hair">
            {list.map((row) => {
              const { transfer, debtId, note, place } = row
              const income = row.kind === 'income'
              const { name, icon, shade } = transfer ? { name: 'Premješteno', icon: 'wallet', shade: 6 as const } : category(row.categoryId)
              const amount = transfer ? formatMoney(row.amountCents) : formatSigned(income ? row.amountCents : -row.amountCents)
              const where = transfer ? `${placeName(transfer.from)} → ${placeName(transfer.to)}` : place && place !== 'account' && placeName(place)
              const detail = [income && 'Prihod', where, note].filter(Boolean).join(' · ')
              const action = transfer ? 'Uredi premještanje' : debtId ? `Otvori dug: ${name}` : `Uredi ${kindNames(row.kind).one.toLowerCase()}: ${name}`
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    aria-label={[action, where, note, amount].filter(Boolean).join(', ')}
                    className="money-row min-h-[54px] w-full rounded-button py-1.5 text-left active:bg-active"
                    onClick={() => onOpen(row)}
                  >
                    <CategoryIcon icon={icon} shade={shade} />
                    <span className="min-w-0 leading-tight wrap-anywhere">
                      <span className="block font-[550]">{name}</span>
                      {detail && <span className="block text-[14px] text-muted">{detail}</span>}
                    </span>
                    <span className={`font-semibold whitespace-nowrap tabular-nums ${transfer ? 'text-muted' : income ? 'text-accent' : ''}`}>{amount}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )) : <EmptyButton icon="wallet" title="Mjesec još nema unosa" text="Dodaj trošak" className="mb-2" onClick={onAdd} />}
      {rows.length > FIRST && (
        <Button className="mb-2 w-full text-[15px]" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Prikaži manje' : `Prikaži sve (${rows.length})`}</Button>
      )}
    </GlassCard>
  )
}
