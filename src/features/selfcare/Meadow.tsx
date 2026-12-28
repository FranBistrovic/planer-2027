import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatDay, weekdayIndex, type DateStr } from '../../domain/dates'
import { speciesOf, spotAt } from '../../domain/meadow'
import { STAGE_NAMES, type Stage } from '../../domain/orchard'
import { landscape, MEADOW_DEFS, round, SMALL } from './meadowArt'

export type Grown = Record<DateStr, Stage>

const DEFS = { __html: MEADOW_DEFS }

/** Crteži na koje se pozivaju sve livade; na ekranu stoje jednom. */
export const MeadowDefs = () => (
  <svg width="0" height="0" className="absolute" aria-hidden="true"><defs dangerouslySetInnerHTML={DEFS} /></svg>
)

/** Dalje biljke su nešto manje. */
const depth = (y: number) => .72 + ((y - 134) / 136) * .26

/** Biljke od straga prema naprijed, da bliža prekrije dalju. */
const backToFront = (days: DateStr[], width: number, height: number) =>
  days.map((date, i) => ({ date, ...spotAt(i, width, height) })).sort((a, b) => a.y - b.y)

function Plant({ date, stage, small }: { date: DateStr; stage: Stage; small?: boolean }) {
  const species = speciesOf(date)
  const name = stage === 1 ? 'sprout' : `${stage === 2 ? 'sapling' : small ? 'simple' : 'tree'}${species}`
  return <use href={`#o-${name}`} transform={species % 2 === weekdayIndex(date) % 2 ? 'scale(-1 1)' : undefined} />
}

/** Koje su biljke narasle dok je isti mjesec na ekranu. */
function useGrowth(period: string, grown: Grown): Grown {
  const [seen, setSeen] = useState({ period, grown })
  const [growth, setGrowth] = useState<Grown>({})
  if (seen.period !== period || seen.grown !== grown) {
    setSeen({ period, grown })
    setGrowth(seen.period === period
      ? Object.fromEntries(Object.entries(grown).filter(([d, stage]) => stage > (seen.grown[d] ?? 0) || growth[d] === stage))
      : {})
  }
  return growth
}

/** Širina slike u pikselima; mreža crteža je ista, pa stabla ni na užem ekranu nisu manja. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.round(ref.current!.clientWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Visina sredine biljke po fazama rasta; ondje je i dodirna površina. */
const MIDDLE = [8, 14, 28, 42]
const REACH = 44

export function Meadow({ month, days, grown, today }: { month: string; days: DateStr[]; grown: Grown; today: DateStr }) {
  const growth = useGrowth(month, grown)
  const navigate = useNavigate()
  const [ref, width] = useWidth()
  const wide = width > 800
  const height = wide ? 320 : 300
  const land = useMemo(() => ({ __html: width ? landscape(width, height) : '' }), [width, height])
  const spots = backToFront(days, width, height)
    .map(({ date, x, y }) => {
      const stage = grown[date] ?? 0
      const scale = round(depth(y) * (wide ? 112 : 100)) / 100
      return { date, stage, scale, x: round(x), y: round(y), middle: round(y - MIDDLE[stage] * scale) }
    })
    .filter(({ date, stage }) => stage || date === today)
  const current = spots.find(({ date }) => date === today)

  /** Dodir izvan dodirnih površina, npr. na vrh krošnje, otvara najbližu biljku. */
  function openNearest(e: MouseEvent<SVGSVGElement>) {
    if ((e.target as Element).closest('a')) return
    const box = e.currentTarget.getBoundingClientRect()
    const distance = (s: (typeof spots)[number]) => Math.hypot(box.x + s.x - e.clientX, box.y + s.middle - e.clientY)
    const nearest = spots.length && spots.reduce((a, b) => (distance(b) < distance(a) ? b : a))
    if (nearest && distance(nearest) < REACH) navigate(`/dan/${nearest.date}`)
  }

  return (
    <div ref={ref} className="meadow-picture orchard-art" style={{ height }}>
      {width > 0 && (
        <svg className="block" width={width} height={height} role="group" aria-label="Livada voćnjaka" onClick={openNearest}>
          <g dangerouslySetInnerHTML={land} />
          {spots.map(({ date, stage, scale, x, y, middle }) => (
            <Link
              key={date}
              to={`/dan/${date}`}
              aria-label={`${formatDay(date)}, ${STAGE_NAMES[stage]}${date === today ? ', danas' : ''}`}
              className="meadow-spot"
            >
              <g transform={`translate(${x} ${y}) scale(${scale})`}>
                {date === today && (
                  <>
                    <ellipse cy="1" rx="42" ry="16" fill="url(#o-glow)" />
                    <ellipse cy="1" rx="27" ry="9.5" fill="url(#o-glow)" />
                  </>
                )}
                {stage > 0 && (
                  <g key={stage} className={growth[date] ? 'meadow-growing' : undefined}><Plant date={date} stage={stage} /></g>
                )}
              </g>
              <circle className="meadow-touch" cx={x} cy={middle} r="22.5" />
            </Link>
          ))}
          {/* Prsten je iznad svih biljaka, da ga bliža krošnja ne sakrije. */}
          {current && (
            <g className="meadow-ring" transform={`translate(${current.x} ${current.y}) scale(${current.scale})`}>
              <ellipse cy="1" rx="27" ry="9.5" stroke="var(--o-glow)" strokeWidth="5.5" opacity=".55" />
              <ellipse cy="1" rx="27" ry="9.5" stroke="var(--o-ring)" strokeWidth="2.6" />
            </g>
          )}
        </svg>
      )}
    </div>
  )
}

/** Mala livada u prikazu godine, bez sitne trave i dodira na pojedini dan. */
export const SmallMeadow = ({ days, grown }: { days: DateStr[]; grown: Grown }) => (
  <svg className="block w-full" viewBox={`0 0 ${SMALL.width} ${SMALL.height}`} aria-hidden="true">
    <use href="#o-small" />
    {days.map((date, i) => ({ date, ...spotAt(i, SMALL.width, 300) })).sort((a, b) => a.y - b.y).map(({ date, x, y }) => {
      const stage = grown[date]
      return stage && (
        <g key={date} transform={`translate(${round(x)} ${round(118 + (y - 134) * .92)}) scale(${round(depth(y) * 98) / 100})`}><Plant date={date} stage={stage} small /></g>
      )
    })}
  </svg>
)
