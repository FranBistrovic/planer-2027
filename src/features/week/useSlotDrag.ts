import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { snapStart, type Hours, type Slot } from '../../domain/week'

/** Koliko dugo treba držati i koliko se prst smije pomaknuti prije podizanja. */
const HOLD_MS = 450
const SLACK = 8
/** Uz rub ekrana stranica se sama pomiče, u pikselima po milisekundi. */
const SCROLL_SPEED = 0.42

export interface Drag {
  slot: Slot
  /** Dan s kojeg je podignuta stavka. */
  origin: number
  day: number
  from: number
}

interface Options {
  grid: RefObject<HTMLElement | null>
  hours: Hours
  onMove: (slot: Slot, days: number, minutes: number) => void
}

/**
 * Premještanje dugim pritiskom pa povlačenjem. Pomak ili pomicanje stranice prije
 * isteka pritiska odustaje, pa obično listanje nikad ne premješta stavku.
 */
export function useSlotDrag({ grid, hours, onMove }: Options) {
  const [drag, setDrag] = useState<Drag>()
  const latest = useRef({ hours, onMove })
  latest.current = { hours, onMove }
  const press = useRef<(event: ReactPointerEvent, slot: Slot, day: number) => void>(undefined)

  useEffect(() => {
    const element = grid.current!
    let timer: ReturnType<typeof setTimeout> | undefined
    let pointer: { id: number; x: number; y: number; startX: number; startY: number } | undefined
    let active: (Drag & { offset: number; moved: boolean }) | undefined
    let frame = 0

    const show = (next: typeof active) => {
      active = next
      setDrag(next && { slot: next.slot, origin: next.origin, day: next.day, from: next.from })
    }
    const release = () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      pointer = undefined
      if (active) show(undefined)
    }

    function place() {
      if (!active || !pointer) return
      const { x, y, startX, startY } = pointer
      // Dok prst miruje, stavka ostaje točno gdje je bila, i kad nije na mreži od 15 minuta.
      if (!active.moved && Math.hypot(x - startX, y - startY) <= SLACK) return
      const columns = [...element.querySelectorAll('[data-column]')].map((c) => c.getBoundingClientRect())
      const found = columns.findIndex((c) => x < c.right)
      const day = found < 0 ? columns.length - 1 : found
      const { hours } = latest.current
      const from = snapStart(hours.first * 60 + y - active.offset - columns[day].top, active.slot, hours)
      if (!active.moved || day !== active.day || from !== active.from) show({ ...active, moved: true, day, from })
    }

    let last = 0
    function scrollAtEdge(now: number) {
      if (!active || !pointer) return
      const elapsed = last ? Math.min(100, now - last) : 0
      last = now
      const top = document.querySelector('[data-heads]')!.getBoundingClientRect().bottom + 30
      const bottom = innerHeight - (document.querySelector<HTMLElement>('.bottom-bar')?.offsetHeight ?? 0) - 70
      const direction = pointer.y > bottom ? 1 : pointer.y < top ? -1 : 0
      if (direction && active.moved) {
        scrollBy(0, direction * SCROLL_SPEED * elapsed)
        place()
      }
      frame = requestAnimationFrame(scrollAtEdge)
    }

    press.current = (event, slot, day) => {
      if (active || event.button || !event.isPrimary) return
      release()
      const { pointerId: id, clientX: x, clientY: y } = event
      pointer = { id, x, y, startX: x, startY: y }
      timer = setTimeout(() => {
        const top = element.querySelector('[data-column]')!.getBoundingClientRect().top + slot.from - latest.current.hours.first * 60
        show({ slot, origin: day, day, from: slot.from, offset: y - top, moved: false })
        last = 0
        frame = requestAnimationFrame(scrollAtEdge)
      }, HOLD_MS)
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!pointer || e.pointerId !== pointer.id) return
      if (!active && Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > SLACK) return release()
      pointer.x = e.clientX
      pointer.y = e.clientY
      place()
    }
    const onPointerUp = (e: PointerEvent) => {
      if (!pointer || e.pointerId !== pointer.id) return
      const dropped = active
      release()
      if (!dropped) return
      // Dodir koji završava povlačenje ne smije otvoriti uređivanje ni novi događaj.
      const swallow = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault() }
      addEventListener('click', swallow, true)
      setTimeout(() => {
        removeEventListener('click', swallow, true)
        const days = dropped.day - dropped.origin
        const minutes = dropped.from - dropped.slot.from
        if (days || minutes) latest.current.onMove(dropped.slot, days, minutes)
      }, 60)
    }
    const onScroll = () => { if (!active) release() }
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') release() }
    const onTouchMove = (e: TouchEvent) => { if (active) e.preventDefault() }
    const onContextMenu = (e: Event) => { if (pointer) e.preventDefault() }

    addEventListener('pointermove', onPointerMove)
    addEventListener('pointerup', onPointerUp)
    addEventListener('pointercancel', release)
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('keydown', onKeyDown)
    element.addEventListener('contextmenu', onContextMenu)
    // React dodirne događaje sluša pasivno, a ovaj mora zaustaviti pomicanje stranice.
    element.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', onPointerMove)
      removeEventListener('pointerup', onPointerUp)
      removeEventListener('pointercancel', release)
      removeEventListener('scroll', onScroll)
      removeEventListener('keydown', onKeyDown)
      element.removeEventListener('contextmenu', onContextMenu)
      element.removeEventListener('touchmove', onTouchMove)
    }
  }, [grid])

  return { drag, press }
}
