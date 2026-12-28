import { useState } from 'react'
import { saveGoals, useLastGoals } from '../../data/goals'
import type { Goals } from '../../data/types'
import { today } from '../../domain/dates'
import { formatDuration } from '../../domain/sleep'
import { MAX_STEPS } from '../../domain/steps'
import { Button } from '../../ui/Button'
import { Field, inputClass } from '../../ui/Field'
import { saved, showToast } from '../../ui/toast'
import { useToday } from '../../ui/useToday'

/** Od 4 do 12 sati, po četvrt sata. */
const SLEEP_CHOICES = Array.from({ length: 33 }, (_, i) => 240 + i * 15)

const fieldsOf = (goals: Goals) => ({ sleep: goals.sleepGoalMin, water: String(goals.waterGoalMl), steps: String(goals.stepGoal) })

export function GoalSettings() {
  const now = useToday()
  const goals = useLastGoals()
  // Upisano vrijedi dok se spremljeni ciljevi ne promijene, spremanjem ili uvozom.
  const [edit, setEdit] = useState<{ of: string; fields: ReturnType<typeof fieldsOf> }>()
  if (!goals) return null
  const version = JSON.stringify(goals)
  const fields = edit?.of === version ? edit.fields : fieldsOf(goals)
  const set = (changes: Partial<typeof fields>) => setEdit({ of: version, fields: { ...fields, ...changes } })
  // Cilj iz kopije može biti i izvan ponuđenih.
  const sleepChoices = [...new Set([...SLEEP_CHOICES, goals.sleepGoalMin])].sort((a, b) => a - b)

  async function save() {
    const work = saveGoals({ sleepGoalMin: fields.sleep, waterGoalMl: Number(fields.water), stepGoal: Number(fields.steps) })
    if (!(await saved(work))) return
    showToast((await work) > today() ? 'Današnje stablo ostaje, a novi ciljevi vrijede od sutra' : 'Ciljevi su spremljeni')
  }

  return (
    <section aria-labelledby="postavke-ciljevi" className="rounded-group bg-fill p-4 shadow-hairline">
      <h2 id="postavke-ciljevi" className="text-[17px]">Dnevni ciljevi</h2>
      <p className="mt-0.5 text-[15px] text-muted">
        {goals.from > now ? 'Ovi ciljevi vrijede od sutra, jer je današnje stablo već naraslo.' : 'Promjena vrijedi od danas, a već narasla stabla ostaju.'}
      </p>
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <div className="grid goal-fields min-w-[300px] max-w-[560px] flex-1 grid-cols-3 gap-3">
          <Field label="San">
            {(id) => (
              <select id={id} className={inputClass} value={fields.sleep} onChange={(e) => set({ sleep: Number(e.target.value) })}>
                {sleepChoices.map((minutes) => <option key={minutes} value={minutes}>{formatDuration(minutes)}</option>)}
              </select>
            )}
          </Field>
          <Field label="Tekućina (ml)">
            {(id) => (
              <input id={id} type="number" inputMode="numeric" min={100} max={10_000} step={1} required autoComplete="off" className={inputClass} value={fields.water} onChange={(e) => set({ water: e.target.value })} />
            )}
          </Field>
          <Field label="Koraci">
            {(id) => (
              <input id={id} type="number" inputMode="numeric" min={100} max={MAX_STEPS} step={1} required autoComplete="off" className={inputClass} value={fields.steps} onChange={(e) => set({ steps: e.target.value })} />
            )}
          </Field>
        </div>
        <Button type="submit" className="min-h-[46px] px-4">Spremi</Button>
      </form>
    </section>
  )
}
