import { useEffect, useRef, useState } from 'react'
import { loadSealed, remember, skyMemory } from '../../data/skyHeart'
import type { DateStr } from '../../domain/dates'
import { keyFrom, nextMessage, unseal, type Opened } from '../../domain/skyHeart'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, inputClass } from '../../ui/Field'
import { HEART } from './skyArt'

interface Props { open: boolean; today: DateStr; onClose: () => void }
type Step = { name: 'wait' | 'ask' } | { name: 'hold' | 'done'; content: Opened }

const TITLES = { wait: 'Tko te najviše voli?', ask: 'Tko te najviše voli?', hold: 'Sad mi daj pusu', done: 'Poruka za tebe' }

export function SkyHeartDialog({ open, ...props }: Props) {
  const [step, setStep] = useState<Step>({ name: 'wait' })
  const close = () => { setStep({ name: 'wait' }); props.onClose() }

  // Zapamćeni ključ preskače pitanje. Ako više ne odgovara zapisu, samo se ponovno pita.
  useEffect(() => {
    if (!open) return
    let current = true
    const { key } = skyMemory()
    const opened = key ? loadSealed().then((sealed) => unseal(key, sealed)).catch(() => undefined) : Promise.resolve(undefined)
    void opened.then((content) => { if (current) setStep(content ? { name: 'hold', content } : { name: 'ask' }) })
    return () => { current = false }
  }, [open])

  return (
    <Dialog small open={open} title={TITLES[step.name]} onClose={close}>
      {step.name === 'ask' && <Question onOpened={(content) => setStep({ name: 'hold', content })} onClose={close} />}
      {step.name === 'hold' && (
        <>
          <HoldHeart onFull={() => setStep({ name: 'done', content: step.content })} />
          <div className="mt-2 flex justify-end"><Button variant="plain" className="px-3" onClick={close}>Zatvori</Button></div>
        </>
      )}
      {step.name === 'done' && <Message content={step.content} today={props.today} onClose={close} />}
    </Dialog>
  )
}

function Question({ onOpened, onClose }: { onOpened: (content: Opened) => void; onClose: () => void }) {
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  async function answer() {
    setBusy(true)
    setProblem('')
    try {
      const sealed = await loadSealed()
      const key = await keyFrom(word, sealed)
      const content = await unseal(key, sealed)
      if (!alive.current) return
      if (content) {
        remember({ key, found: true })
        return onOpened(content)
      }
      setProblem('Hmm, razmisli još malo...')
    } catch {
      setProblem('Nije se učitalo. Pokušaj ponovno.')
    }
    setBusy(false)
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy && word.trim()) void answer() }}>
      <Field label="Odgovor">
        {(id) => (
          <input
            id={id} data-autofocus className={inputClass} value={word} onChange={(e) => { setWord(e.target.value); setProblem('') }}
            autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done"
          />
        )}
      </Field>
      <p role="status" className="-mt-1.5 min-h-6 text-[16px]">{problem}</p>
      <div className="flex justify-end gap-2">
        <Button variant="plain" className="px-3" onClick={onClose}>Zatvori</Button>
        <Button variant="primary" type="submit" className="px-[18px]" aria-disabled={busy}>Odgovori</Button>
      </div>
    </form>
  )
}

const FILL_MS = 2000
const DRAIN_MS = 800

/** Puni se dok je bar jedan dodir na njemu, a kad se svi podignu, prazni se. */
function HoldHeart({ onFull }: { onFull: () => void }) {
  const stage = useRef<HTMLButtonElement>(null)
  const fill = useRef<SVGRectElement>(null)
  const full = useRef(onFull)
  useEffect(() => { full.current = onFull })

  useEffect(() => {
    const element = stage.current!
    const held = new Set<number | string>()
    let value = 0
    let last = 0
    let frame = 0

    function step(time: number) {
      const passed = Math.max(0, Math.min(100, time - last))
      last = time
      value = Math.max(0, Math.min(1, value + (held.size ? passed / FILL_MS : -passed / DRAIN_MS)))
      fill.current!.setAttribute('y', String(19.5 - value * 15))
      if (value === 1) return full.current()
      frame = held.size || value > 0 ? requestAnimationFrame(step) : 0
    }
    function press(id: number | string) {
      held.add(id)
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    }
    const release = (id: number | string) => { held.delete(id) }

    const abort = new AbortController()
    const { signal } = abort
    element.addEventListener('pointerdown', (e) => {
      if (e.button) return
      // Dodir ostaje na srcu i kad se pomakne, a miš treba zadržati.
      if (e.pointerType === 'mouse') element.setPointerCapture(e.pointerId)
      press(e.pointerId)
    }, { signal })
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) element.addEventListener(name, (e) => release(e.pointerId), { signal })
    element.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      e.preventDefault()
      if (!e.repeat) press('tipka')
    }, { signal })
    element.addEventListener('keyup', () => release('tipka'), { signal })
    for (const target of [element, window]) target.addEventListener('blur', () => { if (target === window) held.clear(); else release('tipka') }, { signal })
    // Dugo držanje inače označi tekst ili otvori izbornik; React touchstart sluša pasivno.
    for (const name of ['touchstart', 'contextmenu', 'selectstart', 'dragstart']) element.addEventListener(name, (e) => e.preventDefault(), { signal, passive: false })
    return () => { abort.abort(); cancelAnimationFrame(frame) }
  }, [])

  return (
    <button ref={stage} type="button" aria-label="Drži srce dok se ne napuni" className="sky-hold">
      <svg viewBox="2 3 20 18" aria-hidden="true">
        <defs><clipPath id="srce-puni"><rect ref={fill} x="0" y="19.5" width="24" height="24" /></clipPath></defs>
        <path d={HEART} className="sky-hold-back" />
        <path d={HEART} className="sky-hold-fill" clipPath="url(#srce-puni)" />
      </svg>
    </button>
  )
}

function Message({ content, today, onClose }: { content: Opened; today: DateStr; onClose: () => void }) {
  // Izračunato jednom, prije nego što se današnja poruka zapamti.
  const [{ index, again }] = useState(() => nextMessage(skyMemory(), today, content.messages.length))
  const [status, setStatus] = useState('')
  useEffect(() => { remember({ day: today, index }) }, [today, index])

  async function send() {
    if (navigator.share) {
      try {
        return await navigator.share({ text: content.share })
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(content.share)
      setStatus('Tekst je kopiran.')
    } catch {
      setStatus('Dijeljenje ovdje nije dostupno.')
    }
  }

  return (
    <>
      <FlyingHearts />
      <p className="text-[19px] leading-normal font-medium wrap-anywhere">{content.messages[index]}</p>
      {again && <p className="mt-2 text-[15px] text-muted">Nova te čeka sutra</p>}
      <p role="status" className="mt-2 min-h-6 text-[15px] text-muted">{status}</p>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="plain" className="px-3" onClick={onClose}>Zatvori</Button>
        <Button variant="primary" className="px-[18px]" onClick={() => void send()}>Pošalji pusu</Button>
      </div>
    </>
  )
}

/** Vodoravno mjesto (%), veličina, kašnjenje i zanošenje svakog srca. */
const HEARTS = [
  [8, 26, 0, 30], [18, 40, 350, -24], [27, 22, 700, 36], [36, 34, 120, -30], [44, 48, 500, 20], [52, 24, 0, -36],
  [60, 38, 800, 28], [68, 28, 250, -20], [76, 44, 600, 34], [84, 24, 100, -28], [92, 34, 450, -22],
]

function FlyingHearts() {
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const flights = [...layer.current!.children].map((heart, i) => {
      const [, , delay, sway] = HEARTS[i]
      return heart.animate([
        { opacity: 0, transform: 'translateY(0) scale(.6)' },
        { opacity: .9, transform: `translate(${sway}px, -35vh) scale(1)`, offset: .3 },
        { opacity: 0, transform: `translate(${-sway}px, -105vh) scale(1.1)` },
      ], { duration: 3200, delay, easing: 'ease-out' })
    })
    return () => flights.forEach((flight) => flight.cancel())
  }, [])
  return (
    <div ref={layer} className="sky-hearts" aria-hidden="true">
      {HEARTS.map(([left, size]) => <svg key={left} viewBox="0 0 24 24" style={{ left: `${left}%`, width: size }}><path d={HEART} /></svg>)}
    </div>
  )
}
