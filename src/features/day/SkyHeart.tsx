import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { remember, useSkyMemory } from '../../data/skyHeart'
import { diffDays, type DateStr } from '../../domain/dates'
import { skyAt, skyPoint } from '../../domain/daylight'
import { TAP_PAUSE, TAPS } from '../../domain/skyHeart'
import { HEART, SPARK } from './skyArt'

const FIRST_GLOW = 3000
const GLOW_EVERY = 8000
/** Svaki koji bljesak prati i njihanje. */
const SWAY_EVERY = 3
const TOUCH = 44
const still = matchMedia('(prefers-reduced-motion: reduce)')

/** Mjesta zvjezdica oko sunca ili mjeseca, u gornjem polukrugu, da ne dođu do pozdrava. */
const SPARKS = [[-24, 3], [-18, -12], [0, -18], [18, -12], [24, 3]]

/** Najmanji pomak dodirne površine s kojim ne prekriva pozdrav, vatricu ni gumbe za dan. */
function freeShift(hero: Element, x: number, y: number): [number, number] {
  const frame = hero.getBoundingClientRect()
  const taken = [...hero.querySelectorAll('.hero-text h1, .hero-text p')].flatMap((e) => {
    const range = document.createRange()
    range.selectNodeContents(e)
    // Okvir retka viši je od samih slova za petinu na svakoj strani.
    return [...range.getClientRects()].map((r) => new DOMRect(r.x, r.y + r.height / 5, r.width, r.height * .6))
  }).concat([...hero.querySelectorAll('.hero-side a, .hero-side button')].map((e) => e.getBoundingClientRect()))
  let best: [number, number] = [0, 0]
  let least = Infinity
  for (let dx = -20; dx <= 20; dx += 2) {
    for (let dy = -20; dy <= 20; dy += 2) {
      const [left, top] = [x + dx - TOUCH / 2, y + dy - TOUCH / 2]
      const cost = Math.hypot(dx, dy)
      if (cost >= least || left < frame.left || top < frame.top || left + TOUCH > frame.right || top + TOUCH > frame.bottom) continue
      if (taken.some((b) => left < b.right && b.left < left + TOUCH && top < b.bottom && b.top < top + TOUCH)) continue
      best = [dx, dy]
      least = cost
    }
  }
  return best
}

/** Kratko njihanje sunca ili mjeseca, osim uz smanjeno kretanje. */
function sway(hero: Element, size: number, duration: number) {
  if (still.matches) return
  hero.querySelector('.hero-orb')?.animate(
    { transform: ['none', ...[-4, 3, -2].map((x) => `translateX(${x * size}px) rotate(${x * size * 2.5}deg)`), 'none'] },
    { duration, easing: 'ease-in-out' },
  )
}

/** Srce i zvjezdice uz sunce ili mjesec na Početnoj. */
export function SkyHeart({ now, today, open, onOpen }: { now: Date; today: DateStr; open: boolean; onOpen: () => void }) {
  const { first, found, heartOff } = useSkyMemory()
  const [lit, setLit] = useState(0)
  const spot = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const heart = useRef<SVGSVGElement>(null)
  const timer = useRef(0)

  const { body, progress } = skyAt(now)
  const { x, y } = skyPoint(progress)
  // Srce je prema sredini kartice, a dok je sunce nisko, iznad njega.
  const side = x < 50 ? 1 : -1
  const [heartX, heartY] = y > 40 ? [4 * side, -30] : [35 * side, -8]

  useEffect(() => () => clearTimeout(timer.current), [])
  const sparks = open ? TAPS : lit

  useEffect(() => {
    if (found || heartOff) return
    let count = 0
    let id = 0
    const glow = () => {
      id = window.setTimeout(glow, GLOW_EVERY)
      if (document.hidden) return
      const lights = still.matches ? { opacity: [.6, 1, .6] }
        : { opacity: [.6, 1, 1, .6], filter: ['none', 'drop-shadow(0 0 4px var(--sky-star))', 'drop-shadow(0 0 4px var(--sky-star))', 'none'] }
      heart.current?.animate(lights, { duration: 1500, easing: 'ease-in-out' })
      if (first && diffDays(first, today) >= 1 && count++ % SWAY_EVERY === 0) sway(spot.current!.closest('.hero')!, .6, 1500)
    }
    id = window.setTimeout(glow, FIRST_GLOW)
    return () => clearTimeout(id)
  }, [first, today, found, heartOff])

  // Nakon svakog iscrtavanja: mjesto ovisi o minuti, imenu, nizu i širini.
  useLayoutEffect(() => {
    const hero = spot.current!.closest('.hero')!
    const place = () => {
      const { left, top } = spot.current!.getBoundingClientRect()
      button.current!.style.translate = freeShift(hero, left, top).map((n) => `${n}px`).join(' ')
    }
    place()
    const observer = new ResizeObserver(place)
    for (const e of [hero, ...hero.querySelectorAll('.hero-text > *, .hero-side')]) observer.observe(e)
    return () => observer.disconnect()
  })

  function tap() {
    if (open || lit >= TAPS) return
    const count = lit + 1
    setLit(count)
    sway(spot.current!.closest('.hero')!, 1, 700)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { setLit(0); if (count === TAPS) onOpen() }, count === TAPS ? 600 : TAP_PAUSE)
  }

  return (
    <div className="hero-arc sky-touch">
      <div ref={spot} className="sky-spot" style={{ left: `${x}%`, top: `${y}%` }}>
        {SPARKS.map(([left, top], i) => (
          <svg key={i} aria-hidden="true" viewBox="0 0 10 10" className="sky-spark" data-lit={i < sparks ? '' : undefined} style={{ left, top }}><path d={SPARK} /></svg>
        ))}
        {!heartOff && (
          <svg ref={heart} aria-hidden="true" viewBox="0 0 24 24" className="sky-heart" data-found={found ? '' : undefined} style={{ left: heartX, top: heartY }}><path d={HEART} /></svg>
        )}
        <button ref={button} type="button" aria-label={body === 'sun' ? 'Sunce' : 'Mjesec'} className="sky-button" onClick={tap} />
      </div>
    </div>
  )
}

/** Dan prvog otvaranja ove verzije, od kojeg se broji do rečenice uz pozdrav. */
export function useFirstOpened(today: DateStr) {
  const { first } = useSkyMemory()
  useEffect(() => { if (!first) remember({ first: today }) }, [first, today])
}
