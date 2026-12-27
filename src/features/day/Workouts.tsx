import { useState } from 'react'
import type { Workout } from '../../data/types'
import { addPlannedWorkout, addWorkout, deleteWorkout, updateWorkout } from '../../data/workouts'
import { formatDay, type DateStr } from '../../domain/dates'
import type { Occurrence } from '../../domain/recurrence'
import { toMinutes } from '../../domain/sleep'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { saved } from '../../ui/toast'

const TYPES = ['Pilates', 'Trčanje', 'Teretana', 'Joga', 'Šetnja', 'Ostalo']
const DURATIONS = [30, 45, 60, 90]
const INTENSITIES = ['Lagano', 'Umjereno', 'Snažno']

export function Workouts({ date, workouts }: { date: DateStr; workouts: Workout[] }) {
  const [editing, setEditing] = useState<Workout | 'new'>()
  const close = () => setEditing(undefined)
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-[17px]">Treninzi</h2>
        <button
          type="button"
          aria-label="Dodaj trening"
          onClick={() => setEditing('new')}
          className="-mr-2.5 grid size-11 place-items-center rounded-button text-accent active:bg-active"
        >
          <Icon name="plus" />
        </button>
      </div>
      {workouts.length ? (
        <ul className="pb-1 tabular-nums">
          {workouts.map((w) => (
            <li key={w.id}>
              <button type="button" onClick={() => setEditing(w)} className={`${row} font-medium`}>
                <span className="wrap-anywhere">
                  {w.type}{' '}
                  <span className="font-[450] text-muted">
                    {w.durationMin} min, {INTENSITIES[w.intensity - 1].toLowerCase()}{w.note && `, ${w.note}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button type="button" onClick={() => setEditing('new')} className={`${row} text-muted`}>Upiši vrstu i trajanje treninga</button>
      )}
      <Dialog open={!!editing} title={editing === 'new' ? 'Novi trening' : 'Trening'} onClose={close}>
        <WorkoutForm date={date} workout={editing === 'new' ? undefined : editing} onClose={close} />
      </Dialog>
    </>
  )
}

const row = '-mx-1 flex min-h-11 w-[calc(100%+8px)] items-center rounded-button px-1 text-left active:bg-active'

/** Vrsta iz naslova i trajanje iz vremena planiranog treninga. */
function fromPlan({ event: { title, startTime, endTime }, start, end }: Occurrence) {
  const minutes = startTime && endTime && start === end ? toMinutes(endTime) - toMinutes(startTime) : 0
  return {
    type: TYPES.find((t) => title.toLowerCase().includes(t.toLowerCase())) ?? 'Ostalo',
    durationMin: minutes > 0 ? minutes : undefined,
  }
}

interface FormProps {
  date: DateStr
  workout?: Workout
  /** Planirani događaj koji se označava odrađenim. */
  plan?: Occurrence
  onClose: () => void
}

export function WorkoutForm({ date, workout, plan, onClose }: FormProps) {
  const initial = workout ?? (plan && fromPlan(plan))
  const [type, setType] = useState(initial?.type ?? TYPES[0])
  // Ponuđeno trajanje ili, ako ga nema, vlastito upisano u polje.
  const [preset, setPreset] = useState(DURATIONS.find((d) => d === (initial?.durationMin ?? 45)))
  const [custom, setCustom] = useState(preset ? '' : String(initial?.durationMin))
  const [intensity, setIntensity] = useState<Workout['intensity']>(workout?.intensity ?? 2)
  const [note, setNote] = useState(workout?.note ?? '')
  const [saving, setSaving] = useState(false)

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        setSaving(true)
        const fields = { type, durationMin: preset ?? Number(custom), intensity, note: note.trim() || undefined }
        if (await saved(workout ? updateWorkout(workout.id, fields) : plan ? addPlannedWorkout(plan, fields) : addWorkout(date, fields))) onClose()
        else setSaving(false)
      }}
    >
      {plan && <p className="-mt-2 text-[14px] wrap-anywhere text-muted">{plan.event.title}, {formatDay(plan.start).toLowerCase()}</p>}
      <Choices
        legend="Vrsta"
        name="type"
        value={type}
        onChange={setType}
        choices={[...new Set([...TYPES, type])].map((t) => ({ value: t, content: t }))}
      />
      <Choices
        legend="Trajanje"
        name="duration"
        value={preset}
        onChange={(d) => { setPreset(d); setCustom('') }}
        choices={DURATIONS.map((d) => ({ value: d, content: `${d} min` }))}
      >
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={1439}
          step={1}
          aria-label="Drugo trajanje u minutama"
          placeholder="Drugo"
          required={!preset}
          value={custom}
          onChange={(e) => { setCustom(e.target.value); setPreset(undefined) }}
          className={`${inputClass} !w-[88px] placeholder:text-muted`}
        />
      </Choices>
      <Choices
        legend="Intenzitet"
        name="intensity"
        value={intensity}
        onChange={(i) => setIntensity(i as Workout['intensity'])}
        choices={INTENSITIES.map((content, i) => ({ value: i + 1, content }))}
      />
      <Field label="Bilješka">
        {(id) => <input id={id} className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" />}
      </Field>
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        onDelete={workout && (async () => { if (await saved(deleteWorkout(workout.id))) onClose() })}
      />
    </form>
  )
}
