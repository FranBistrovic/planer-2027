import { useState } from 'react'
import { deleteSteps, restoreSteps, saveSteps } from '../../data/steps'
import type { Steps } from '../../data/types'
import { formatDay, type DateStr } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { MAX_STEPS, parseSteps } from '../../domain/steps'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { saved, showToast } from '../../ui/toast'

const action = 'grid-flow-col justify-center gap-[7px] px-2 text-[15px]'

export function StepsCard({ date, steps, goal }: { date: DateStr; steps: Steps | undefined; goal: number }) {
  const [entering, setEntering] = useState(false)
  /** Broj iz međuspremnika koji čeka potvrdu. */
  const [pasted, setPasted] = useState<number>()

  async function paste() {
    let text: string
    try {
      text = await navigator.clipboard.readText()
    } catch {
      return showToast('Lijepljenje nije dopušteno. Broj možeš upisati ručno.')
    }
    const count = parseSteps(text)
    if (count === undefined) showToast('U međuspremniku nije samo broj koraka. Ništa nije spremljeno.')
    else setPasted(count)
  }

  async function remove() {
    if (!steps || !(await saved(deleteSteps(date)))) return
    setEntering(false)
    showToast('Koraci su uklonjeni', () => { void saved(restoreSteps(steps)) })
  }

  const percent = steps ? Math.min(100, Math.floor((steps.count / goal) * 100)) : 0
  return (
    <section aria-labelledby="koraci" className="glass-still flex flex-col justify-between gap-2 px-4 py-3 [grid-area:steps]">
      <div className="flex items-baseline justify-between gap-1.5 whitespace-nowrap tabular-nums">
        <h2 id="koraci" className="text-[17px]">Koraci</h2>
        <p role="status" className="text-[14px] text-muted">
          {steps
            ? <><b className="text-[19px] font-semibold text-ink">{formatNumber(steps.count)}</b> / {formatNumber(goal)}</>
            : `cilj ${formatNumber(goal)}`}
        </p>
      </div>
      {steps ? (
        <div role="img" aria-label={`${percent} % dnevnog cilja`} className="h-1.5 overflow-hidden rounded-full bg-active">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
      ) : (
        <p className="text-[15px] text-muted">Upiši ukupan broj za dan</p>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <Button aria-label={steps ? 'Ispravi korake' : 'Upiši korake'} className={action} onClick={() => setEntering(true)}>
          <Icon name="pen" className="size-[18px] text-accent" />{steps ? 'Ispravi' : 'Upiši'}
        </Button>
        <Button aria-label="Zalijepi broj koraka" className={action} onClick={() => void paste()}>
          <Icon name="paste" className="size-[18px] text-accent" />Zalijepi
        </Button>
      </div>

      <Dialog open={entering} title="Koraci" onClose={() => setEntering(false)}>
        <StepsForm date={date} current={steps?.count} onClose={() => setEntering(false)} onRemove={steps && remove} />
      </Dialog>
      <Dialog open={pasted !== undefined} title="Spremiti korake?" onClose={() => setPasted(undefined)}>
        <PasteForm date={date} count={pasted!} current={steps?.count} onClose={() => setPasted(undefined)} />
      </Dialog>
    </section>
  )
}

/** Sprema jednom i zatvara dijalog ako je uspjelo. */
function useSave(date: DateStr, onClose: () => void) {
  const [saving, setSaving] = useState(false)
  return async (count: number) => {
    if (saving) return
    setSaving(true)
    if (await saved(saveSteps(date, count))) onClose()
    else setSaving(false)
  }
}

interface FormProps {
  date: DateStr
  current: number | undefined
  onClose: () => void
}

function StepsForm({ date, current, onClose, onRemove }: FormProps & { onRemove?: () => void }) {
  const [value, setValue] = useState(String(current ?? ''))
  const save = useSave(date, onClose)
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(Number(value)) }}>
      <p className="-mt-2 text-muted">{formatDay(date)}</p>
      <Field label="Ukupan broj koraka za dan">
        {(id) => (
          <input
            id={id}
            data-autofocus
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_STEPS}
            step={1}
            required
            className={inputClass}
            value={value}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </Field>
      <DialogActions submit="Spremi" onCancel={onClose} undoable deleteLabel="Ukloni" onDelete={onRemove} />
    </form>
  )
}

function PasteForm({ date, count, current, onClose }: FormProps & { count: number }) {
  const save = useSave(date, onClose)
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(count) }}>
      <div>
        <p className="text-[34px] leading-tight font-semibold tracking-[-.02em] tabular-nums">{formatNumber(count)}</p>
        <p className="text-muted">{formatDay(date)}</p>
      </div>
      {current !== undefined && <p>Zamjenjuje dosadašnji broj: <b className="font-semibold tabular-nums">{formatNumber(current)}</b></p>}
      <DialogActions submit="Spremi" onCancel={onClose} />
    </form>
  )
}
