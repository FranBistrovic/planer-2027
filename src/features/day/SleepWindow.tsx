import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { deleteSleep, saveSleep } from '../../data/sleep'
import type { Sleep } from '../../data/types'
import type { DateStr } from '../../domain/dates'
import { ARC, arcPoint, handlePosition, isOnArc, moveHandle, pointPosition, type Handle, type SkyTimes } from '../../domain/sky'
import { formatDuration, goalText, sleepMinutes, toMinutes, toTime } from '../../domain/sleep'
import { Icon } from '../../ui/icons'
import { saved as savedOk } from '../../ui/toast'

/** Položaj mjeseca i sunca dok ništa nije upisano; ne sprema se. */
const RESTING: SkyTimes = { bed: 23 * 60, wake: 7 * 60 }

const LABELS: Record<Handle, { slider: string; field: string; input: string }> = {
  bed: { slider: 'Odlazak na spavanje', field: 'Na spavanje', input: 'Točno vrijeme odlaska na spavanje' },
  wake: { slider: 'Buđenje', field: 'Buđenje', input: 'Točno vrijeme buđenja' },
}
const HANDLES: Handle[] = ['bed', 'wake']
const KEYS: Record<string, number> = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30, Home: -ARC, End: ARC }

/** Položaj, veličina i sjaj; nijedna nije iza teksta u sredini. */
const STARS = [
  [58, 92, .9, .8], [96, 64, .7, .6], [118, 24, 1, .8], [52, 156, .7, .6], [28, 176, 1, .7],
  [76, 190, .7, .5], [152, 66, .8, .6], [56, 212, .8, .6], [232, 206, .7, .4],
]

interface Drag {
  pointer: number
  /** Nepoznata dok se ručke preklapaju, a smjer pokreta još nije jasan. */
  handle?: Handle
  start: number
  offset: number
  moved: boolean
}

export function SleepWindow({ date, saved, goal }: { date: DateStr; saved: Sleep | undefined; goal: number }) {
  // Izmjena koja se još povlači ili sprema; kad baza vrati isto, više nije potrebna.
  const [local, setLocalState] = useState<SkyTimes>()
  const [dragging, setDragging] = useState<Handle>()
  const stored = saved && { bed: toMinutes(saved.bedTime), wake: toMinutes(saved.wakeTime) }
  const times = local ?? stored ?? RESTING
  const isSet = !!(local ?? stored)

  // Događaji mogu stići prije novog iscrtavanja, pa čitaju zadnju vrijednost odavde.
  const latest = useRef(times)
  latest.current = times
  const setLocal = (next: SkyTimes | undefined) => {
    if (next) latest.current = next
    setLocalState(next)
  }
  useEffect(() => {
    if (dragging || !local || local.bed !== stored?.bed || local.wake !== stored.wake) return
    // Samo ako u međuvremenu nije stigla novija izmjena.
    setLocalState((current) => (current === local ? undefined : current))
  })

  // Brzi pomaci ne čekaju u redu: dok jedan upis traje, pamti se samo zadnje stanje (`null` briše unos).
  const writing = useRef(false)
  const unsaved = useRef<SkyTimes | null>(undefined)
  async function write(next: SkyTimes | null) {
    unsaved.current = next
    if (writing.current) return
    writing.current = true
    while (unsaved.current !== undefined) {
      const times: SkyTimes | null = unsaved.current
      unsaved.current = undefined
      await savedOk(
        times ? saveSleep({ date, bedTime: toTime(times.bed), wakeTime: toTime(times.wake) }) : deleteSleep(date),
      )
    }
    writing.current = false
  }

  function commit() {
    if (latest.current.bed !== latest.current.wake) void write(latest.current)
  }

  // Obrisani unos može se vratiti sve do novog unosa ili odlaska s dana.
  const [removed, setRemoved] = useState<SkyTimes>()
  function edit(next: SkyTimes) {
    setRemoved(undefined)
    setLocal(next)
  }
  const entry = local && local.bed !== local.wake ? local : stored
  function remove() {
    if (!entry) return
    setRemoved(entry)
    setLocal(undefined)
    void write(null)
  }
  function restore(times: SkyTimes) {
    edit(times)
    commit()
  }

  const dial = useRef<HTMLDivElement>(null)
  const handles = useRef<Partial<Record<Handle, HTMLButtonElement | null>>>({})
  const drag = useRef<Drag>(undefined)

  function pointerPosition(e: PointerEvent) {
    const box = dial.current!.getBoundingClientRect()
    const scale = 300 / box.width
    return pointPosition((e.clientX - box.left) * scale, (e.clientY - box.top) * scale)
  }

  function grab(handle: Handle, d: Drag) {
    d.handle = handle
    d.offset = handlePosition(handle, latest.current[handle]) - d.start
    setDragging(handle)
    handles.current[handle]!.focus({ preventScroll: true })
  }

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const d: Drag = { pointer: e.pointerId, start: pointerPosition(e), offset: 0, moved: false }
    drag.current = d
    const [bed, wake] = HANDLES.map((h) => {
      const box = handles.current[h]!.getBoundingClientRect()
      return Math.hypot(e.clientX - box.x - box.width / 2, e.clientY - box.y - box.height / 2)
    })
    // Kad se ručke preklapaju, hvata se bliža; ako su podjednako blizu, odlučuje smjer pokreta.
    if (bed < 27 && wake < 27 && Math.abs(bed - wake) < 12) return
    grab(bed < wake ? 'bed' : 'wake', d)
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current
    if (d?.pointer !== e.pointerId) return
    const pos = pointerPosition(e)
    const { bed, wake } = latest.current
    if (!d.handle) {
      if (Math.abs(pos - d.start) < 8) return
      const bedFirst = handlePosition('bed', bed) <= handlePosition('wake', wake)
      grab(pos < d.start === bedFirst ? 'bed' : 'wake', d)
    }
    const next = moveHandle(latest.current, d.handle!, pos + d.offset)
    if (!d.moved && next.bed === bed && next.wake === wake) return
    d.moved = true
    edit(next)
  }

  function onPointerEnd(e: PointerEvent) {
    const d = drag.current
    if (d?.pointer !== e.pointerId) return
    drag.current = undefined
    setDragging(undefined)
    if (d.moved) commit()
  }

  function onKeyDown(e: KeyboardEvent, handle: Handle) {
    const delta = KEYS[e.key]
    if (!delta) return
    e.preventDefault()
    edit(moveHandle(latest.current, handle, handlePosition(handle, latest.current[handle]) + delta))
    commit()
  }

  const bedPos = handlePosition('bed', times.bed)
  const wakePos = handlePosition('wake', times.wake)
  const from = arcPoint(bedPos)
  const to = arcPoint(wakePos)
  const minutes = sleepMinutes(times.bed, times.wake)

  return (
    <section aria-label="San" aria-busy={!!local} className="window">
      <div className="window-frame">
        <div
          className="window-pane"
          // Sjaj prati sunce.
          data-empty={isSet ? undefined : ''}
          ref={(pane) => {
            pane?.style.setProperty('--sun-x', `${to.x / 3}%`)
            pane?.style.setProperty('--sun-y', `${to.y / 3}cqw`)
          }}
        >
          <svg className="absolute inset-0 size-full" viewBox="0 0 300 300" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
            {STARS.map(([cx, cy, r, opacity]) => <circle key={cx} cx={cx} cy={cy} r={r} opacity={opacity} fill="var(--sky-star)" />)}
          </svg>

          <div ref={dial} className="window-dial">
            <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 300 160" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="slept" gradientUnits="userSpaceOnUse" x1="34" x2="266" y1="0" y2="0">
                  <stop offset=".1" stopColor="var(--slept-start)" />
                  <stop offset=".85" stopColor="var(--slept-end)" />
                </linearGradient>
              </defs>
              <path d="M34 150A116 116 0 0 1 266 150" stroke="var(--sky-track)" strokeWidth="2" strokeLinecap="round" />
              <path pathLength="20" d="M43 150A107 107 0 0 1 257 150" stroke="var(--sky-tick)" strokeWidth="4" strokeDasharray=".05 .95" />
              {isSet && bedPos < wakePos && (
                <path d={`M${from.x} ${from.y}A116 116 0 0 1 ${to.x} ${to.y}`} stroke="url(#slept)" strokeWidth="4" strokeLinecap="round" />
              )}
            </svg>
            {HANDLES.map((h) => {
              const point = h === 'bed' ? from : to
              return (
                <button
                  key={h}
                  type="button"
                  ref={(e) => { handles.current[h] = e }}
                  role="slider"
                  aria-label={LABELS[h].slider}
                  aria-valuemin={0}
                  aria-valuemax={ARC}
                  aria-valuenow={h === 'bed' ? bedPos : wakePos}
                  aria-valuetext={isSet ? toTime(times[h]) : 'nije upisano'}
                  data-dragging={dragging === h ? '' : undefined}
                  data-dim={!isSet || !isOnArc(times[h]) ? '' : undefined}
                  className="window-handle"
                  style={{ left: `${point.x / 3}%`, top: `${point.y / 1.6}%` }}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerEnd}
                  onPointerCancel={onPointerEnd}
                  onKeyDown={(e) => onKeyDown(e, h)}
                >
                  {h === 'bed' ? (
                    <svg viewBox="0 0 36 36" aria-hidden="true">
                      <circle cx="18" cy="18" r="17" fill="var(--moon-disc)" stroke="var(--moon-ring)" />
                      <path d="M24.5 21.4A8.6 8.6 0 1 1 15.3 9.5 7 7 0 0 0 24.5 21.4Z" fill="var(--moon)" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 36 36" aria-hidden="true">
                      <circle cx="18" cy="18" r="17" fill="var(--sun-halo)" />
                      <circle cx="18" cy="18" r="10.5" fill="var(--sun)" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>

          <div className="window-middle">
            <h2 className="text-[14px] font-medium tracking-normal">San</h2>
            {isSet ? (
              <>
                <p className="text-[29px] leading-tight font-semibold tracking-[-.02em]">{minutes ? formatDuration(minutes) : '–'}</p>
                <p className="text-[14px]">{goalText(minutes, goal)}</p>
              </>
            ) : (
              <div className="mx-auto max-w-[50cqw]">
                <p className="text-[17px] leading-snug font-semibold">Još nije upisano</p>
                <p className="mt-0.5 text-[13px] leading-tight text-balance">
                  {toTime(RESTING.bed)} i {toTime(RESTING.wake)} samo su početni položaji. Pomakni ih ili upiši vrijeme.
                </p>
              </div>
            )}
          </div>

          {(entry || removed) && (
            <button
              type="button"
              onClick={() => (entry ? remove() : restore(removed!))}
              className="absolute bottom-[72px] left-1/2 z-2 flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-button px-3 text-[14px] font-medium whitespace-nowrap focus-visible:outline-current active:underline"
            >
              {!entry && <Icon name="undo" className="size-4" />}
              {entry ? 'Obriši unos' : 'Poništi brisanje'}
            </button>
          )}

          <div className="absolute inset-x-2.5 bottom-2.5 z-2 grid grid-cols-2 gap-2">
            {HANDLES.map((h) => (
              <label key={h} className="window-time">
                <span className="block text-[13px]">{LABELS[h].field}</span>
                <span className="block text-[21px] leading-tight font-semibold">{isSet ? toTime(times[h]) : 'Upiši'}</span>
                <TimeInput
                  label={LABELS[h].input}
                  value={toTime(times[h])}
                  onChange={(value) => {
                    edit({ ...latest.current, [h]: toMinutes(value) })
                    commit()
                  }}
                  onClear={remove}
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

interface TimeInputProps {
  label: string
  value: string
  onChange: (value: string) => void
  onClear: () => void
}

/**
 * React ne upravlja vrijednošću dok je polje u fokusu, da ne prekine tipkanje sata.
 * Prazno polje pri izlasku (na iPadu gumb za poništavanje u biraču) znači brisanje.
 */
function TimeInput({ label, value, onChange, onClear }: TimeInputProps) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (document.activeElement !== input.current) input.current!.value = value
  }, [value])
  return (
    <input
      ref={input}
      type="time"
      aria-label={label}
      defaultValue={value}
      onChange={(e) => { if (e.target.value) onChange(e.target.value) }}
      onClick={(e) => {
        try {
          e.currentTarget.showPicker()
        } catch {
          // Preglednik birač otvara sam ili ga nema; upis tipkovnicom radi svejedno.
        }
      }}
      onBlur={(e) => {
        if (e.target.value) return
        e.target.value = value
        onClear()
      }}
    />
  )
}
