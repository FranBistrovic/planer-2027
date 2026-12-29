import { useLayoutEffect, useRef, useState } from 'react'
import type { MoneyKind } from '../../data/types'
import { formatMonth, monthName, type DateStr } from '../../domain/dates'
import { sumYear, type LedgerEntry, type MonthTotals } from '../../domain/ledger'
import { formatMoney } from '../../domain/money'
import { Icon } from '../../ui/icons'
import { usePhone } from '../../ui/usePhone'
import { KINDS } from './kinds'

/** Širina kartice, da slova u grafu ostanu iste veličine na svakom uređaju. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const measure = () => setWidth(ref.current!.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

interface BarProps {
  kind: MoneyKind
  x: number
  y: number
  width: number
  bottom: number
  picked?: boolean
}

/** Stupac zaobljen samo na vrhu. Prihod je uvijek pun, a trošak blijed s rubom; odabrani ima deblji rub. */
function Bar({ kind, x, y, width, bottom, picked }: BarProps) {
  const height = bottom - y
  const r = Math.min(5, width / 2, height)
  return (
    <path
      data-stupac={kind}
      d={`M${x} ${bottom}v${r - height}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}v${height - r}z`}
      className={`chart-bar is-${kind} ${picked ? 'is-picked' : ''}`}
    />
  )
}

/** I najmanji iznos uz jako velik ostaje vidljiv. */
const topOf = (cents: number, max: number, top: number, bottom: number) => (cents ? Math.min(bottom - 3, bottom - (cents / max) * (bottom - top)) : bottom)

const Empty = ({ children }: { children: string }) => <p className="grid h-full place-items-center px-3 text-center text-[15px] text-muted">{children}</p>

const LETTER = .59

/** Primljeno i Potrošeno u mjesecu odabranom u pregledu. */
export function MonthChart({ month, totals }: { month: string; totals: MonthTotals }) {
  const [ref, width] = useWidth()
  // Na iPadu stoji uz graf godine, pa je jednako visok.
  const [height, top] = [usePhone() ? 224 : 266, 30]
  const bottom = height - 26
  const columns = [{ kind: 'income', name: 'Primljeno', cents: totals.income }, { kind: 'expense', name: 'Potrošeno', cents: totals.expense }] as const
  const max = Math.max(totals.income, totals.expense)
  const longest = Math.max(...columns.map((c) => formatMoney(c.cents).length))
  // Dva najdulja iznosa stoje jedan pokraj drugoga.
  const size = Math.min(16, (width * .46 - 6) / (longest * LETTER))
  const barWidth = Math.min(72, width * .26)
  return (
    <section aria-labelledby="graf-mjesec" className="money-month glass-still">
      <h2 id="graf-mjesec" className="flex min-h-[52px] items-center px-0.5 text-[20px]">{formatMonth(month)}</h2>
      <div ref={ref} className="chart" style={{ height }}>
        {!max ? <Empty>U ovom mjesecu još nema unosa.</Empty> : width > 0 && (
          <svg width={width} height={height} role="img" aria-label={columns.map((c) => `${c.name} ${formatMoney(c.cents)}`).join(', ')}>
            {columns.map(({ kind, name, cents }, i) => {
              const x = width * (i ? .73 : .27)
              const y = topOf(cents, max, top, bottom)
              return (
                <g key={kind}>
                  {cents > 0 && <Bar kind={kind} x={x - barWidth / 2} y={y} width={barWidth} bottom={bottom} />}
                  <text x={x} y={y - 9} textAnchor="middle" fontSize={size} fontWeight="600">{formatMoney(cents)}</text>
                  <text x={x} y={height - 6} textAnchor="middle" fontSize="14.5" className="is-soft">{name}</text>
                </g>
              )
            })}
            <path d={`M0 ${bottom}H${width}`} stroke="var(--field)" />
          </svg>
        )}
      </div>
    </section>
  )
}

const arrow = 'grid size-11 flex-none place-items-center rounded-button text-accent active:bg-active'
const Dashes = () => <svg width="22" height="4" aria-hidden="true"><path d="M0 2h22" className="chart-average" /></svg>

interface YearProps {
  entries: LedgerEntry[]
  /** Odabrani mjesec "YYYY-MM"; može biti i izvan prikazane godine. */
  month: string
  year: string
  today: DateStr
  onMonth: (month: string) => void
  onYear: (year: string) => void
}

/** Dvanaest mjeseci godine. Dodir na stupac odabire mjesec, a strelice mijenjaju samo godinu. */
export function YearChart({ entries, month, year, today, onMonth, onYear }: YearProps) {
  const [ref, width] = useWidth()
  const [kind, setKind] = useState<MoneyKind>('expense')
  const { months, total, average } = sumYear(entries, year, kind, today)
  const max = Math.max(...months.map((m) => m.cents))
  const [height, top] = [202, 34]
  const bottom = height - 26
  const step = width / 12
  const barWidth = Math.min(30, step * .68)
  const center = (i: number) => step * (i + .5)
  const yOf = (cents: number) => topOf(cents, max, top, bottom)
  const picked = months.findIndex((m) => m.month === month)
  const amount = picked < 0 ? '' : formatMoney(months[picked].cents)
  const half = (amount.length * LETTER * 15.5) / 2
  const shift = (count: number) => onYear(String(Number(year) + count).padStart(4, '0'))
  return (
    <section aria-labelledby="graf-godina" className="money-year glass-still">
      <div className="flex min-h-[52px] items-center justify-between gap-2 px-0.5">
        <h2 id="graf-godina" className="text-[20px]">Godina</h2>
        <div role="group" aria-label="Prikaži u grafu godine" className="flex gap-1 rounded-group bg-active p-1">
          {KINDS.map(({ kind: value, many }) => (
            <button
              key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}
              className="min-h-11 rounded-button px-3 text-[15px] font-[550] aria-pressed:bg-accent aria-pressed:text-on-accent"
            >
              {many}
            </button>
          ))}
        </div>
      </div>
      <div className="-mx-1 flex min-h-11 flex-wrap items-center">
        <button type="button" aria-label="Prethodna godina" disabled={Number(year) <= 1} className={arrow} onClick={() => shift(-1)}><Icon name="left" /></button>
        <p aria-live="polite" className="text-[17px] font-semibold">{year}.</p>
        <button type="button" aria-label="Sljedeća godina" disabled={Number(year) >= 9999} className={arrow} onClick={() => shift(1)}><Icon name="right" /></button>
        <p className="ml-auto pr-1.5 text-right whitespace-nowrap"><span className="text-[14px] text-muted">Ukupno</span> <b className="text-[17px] font-semibold tabular-nums">{formatMoney(total)}</b></p>
      </div>
      <p className="flex min-h-[22px] items-center justify-end gap-1.5 px-0.5 text-[14px] text-muted">
        {average !== undefined && total > 0 && <><Dashes />Prosjek <span className="tabular-nums">{formatMoney(average)}</span></>}
      </p>
      <div ref={ref} className="chart" style={{ height }}>
        {!total ? <Empty>{`U ${Number(year)}. još nema ${kind === 'expense' ? 'troškova' : 'prihoda'}.`}</Empty> : width > 0 && (
          <>
            <svg width={width} height={height} aria-hidden="true">
              {months.map(({ month: id, cents }, i) => cents > 0 && (
                <Bar key={id} kind={kind} x={center(i) - barWidth / 2} y={yOf(cents)} width={barWidth} bottom={bottom} picked={i === picked} />
              ))}
              {average !== undefined && <path d={`M0 ${yOf(average)}H${width}`} className="chart-average" />}
              <path d={`M0 ${bottom}H${width}`} stroke="var(--field)" />
              {months.map(({ month: id }, i) => (
                <text key={id} x={center(i)} y={height - 8} textAnchor="middle" fontSize="12.5" fontWeight={i === picked ? 750 : 450} className={i === picked ? '' : 'is-soft'}>{monthName(id).slice(0, 3)}</text>
              ))}
              {amount && (
                <>
                  {yOf(months[picked].cents) > 30 && <path d={`M${center(picked)} 22V${yOf(months[picked].cents) - 4}`} stroke="var(--field)" />}
                  <text x={Math.max(half, Math.min(width - half, center(picked)))} y="16" textAnchor="middle" fontSize="15.5" fontWeight="700" data-odabrani="">{amount}</text>
                </>
              )}
            </svg>
            {months.map(({ month: id, cents }, i) => (
              <button
                key={id} type="button" aria-label={`${formatMonth(id)}: ${formatMoney(cents)}`} aria-pressed={i === picked}
                className="chart-hit" style={{ left: step * i, width: step }} onClick={() => onMonth(id)}
              />
            ))}
          </>
        )}
      </div>
    </section>
  )
}
