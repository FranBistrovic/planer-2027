import { useState } from 'react'
import { addDrink, undoLastDrink } from '../../data/drinks'
import type { Drink } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { saved } from '../../ui/toast'

const AMOUNTS = [200, 300, 500]
const link = 'flex min-h-11 min-w-11 items-center gap-[5px] rounded-button px-1 text-[15px] portrait:max-[790px]:px-0.5 portrait:max-[790px]:text-[14px] font-medium whitespace-nowrap active:bg-active disabled:text-muted'

export function WaterCard({ date, drinks, goal }: { date: DateStr; drinks: Drink[]; goal: number }) {
  const [asking, setAsking] = useState(false)
  const total = drinks.reduce((sum, d) => sum + d.ml, 0)
  const last = drinks.at(-1)

  return (
    <GlassCard
      aria-labelledby="tekucina"
      className="water-card grid items-center pt-3.5 pb-2.5 tabular-nums [grid-area:water]"
    >
      <Cup level={Math.min(total / goal, 1)} />
      <div>
        <div className="mb-[9px] flex items-baseline justify-between gap-1.5 whitespace-nowrap">
          <h2 id="tekucina" className="text-[17px]">Tekućina</h2>
          <p role="status" className="text-[14px] text-muted portrait:max-[790px]:text-[13px]">
            <b className="text-[19px] font-semibold text-ink portrait:max-[790px]:text-[17px]">{formatNumber(total)}</b> / {formatNumber(goal)} ml
          </p>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {AMOUNTS.map((ml) => (
            <Button key={ml} aria-label={`Dodaj ${ml} ml`} onClick={() => saved(addDrink(date, ml))}>+{ml}</Button>
          ))}
        </div>
        <div className="flex justify-between">
          <button type="button" className={link} onClick={() => setAsking(true)}>Drugi iznos</button>
          <button type="button" className={link} disabled={!last} onClick={() => saved(undoLastDrink(date))}>
            <Icon name="undo" className={`size-[17px] ${last ? 'text-accent' : ''}`} />
            Poništi{last && ` ${formatNumber(last.ml)}`}
          </button>
        </div>
      </div>
      <Dialog open={asking} title="Drugi iznos" onClose={() => setAsking(false)}>
        <AmountForm date={date} onClose={() => setAsking(false)} />
      </Dialog>
    </GlassCard>
  )
}

function AmountForm({ date, onClose }: { date: DateStr; onClose: () => void }) {
  const [ml, setMl] = useState('')
  const [saving, setSaving] = useState(false)
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        setSaving(true)
        if (await saved(addDrink(date, Number(ml)))) onClose()
        else setSaving(false)
      }}
    >
      <Field label="Količina u ml">
        {(id) => (
          <input id={id} data-autofocus type="number" inputMode="numeric" min={1} max={5000} step={1} required className={inputClass} value={ml} onChange={(e) => setMl(e.target.value)} />
        )}
      </Field>
      <DialogActions submit="Dodaj" onCancel={onClose} />
    </form>
  )
}

function Cup({ level }: { level: number }) {
  // Prazna čaša je zaista prazna, bez vala na dnu.
  const y = level ? 121 - level * 106 : 132
  return (
    <svg className="cup block overflow-visible" viewBox="0 0 74 124" fill="none" aria-hidden="true">
      <defs>
        <clipPath id="cup"><path d="M4 3L12 111Q13 121 23 121H51Q61 121 62 111L70 3Z" /></clipPath>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="var(--water-top)" />
          <stop offset="1" stopColor="var(--water-bottom)" />
        </linearGradient>
      </defs>
      <g clipPath="url(#cup)">
        <rect width="74" height="124" fill="var(--fill)" />
        <path className="cup-level" style={{ transform: `translateY(${y}px)` }} d="M0 0Q18 -6 37 0T74 0V130H0Z" fill="url(#water)" />
        <path d="M13 10L20 106" stroke="var(--cup-shine)" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <path d="M4 3L12 111Q13 121 23 121H51Q61 121 62 111L70 3" stroke="var(--cup-line)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
