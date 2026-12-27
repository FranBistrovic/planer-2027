import { useState } from 'react'
import { Link } from 'react-router'
import { formatDay, weekdayIndex, type DateStr } from '../../domain/dates'
import { speciesOf, SPOTS } from '../../domain/island'
import { STAGE_NAMES, type Stage } from '../../domain/orchard'
import { ISLAND_DEFS, randomFrom, round } from './islandArt'

export type Grown = Record<DateStr, Stage>

const DEFS = { __html: ISLAND_DEFS }

/** Crteži na koje se pozivaju svi otoci; na ekranu stoji jednom. */
export const IslandDefs = () => (
  <svg width="0" height="0" className="absolute" aria-hidden="true"><defs dangerouslySetInnerHTML={DEFS} /></svg>
)

/** Dalje biljke su nešto manje. */
const depth = (y: number) => .84 + ((y - 90) / 345) * .3

/** Biljke od straga prema naprijed, da bliža prekrije dalju. */
const backToFront = (days: DateStr[]) =>
  days.map((date, i) => ({ date, x: SPOTS[i][0], y: SPOTS[i][1] })).sort((a, b) => a.y - b.y)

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

export function Island({ month, days, grown, today }: { month: string; days: DateStr[]; grown: Grown; today: DateStr }) {
  const growth = useGrowth(month, grown)
  return (
    <div className="island-picture orchard-art">
      <Sky />
      <svg className="island" viewBox="0 4 940 652" role="group" aria-label="Otok voćnjaka">
        <use href="#o-land" />
        <use href="#o-tufts" />
        {backToFront(days).map(({ date, x, y }) => {
          const stage = grown[date] ?? 0
          const isToday = date === today
          if (!stage && !isToday) return null
          return (
            <Link
              key={date}
              to={`/dan/${date}`}
              aria-label={`${formatDay(date)}, ${STAGE_NAMES[stage]}${isToday ? ', danas' : ''}`}
              className="island-spot"
            >
              <g transform={`translate(${x} ${y}) scale(${round(depth(y) * 10) / 10})`}>
                {isToday && (
                  <>
                    <ellipse cy="1" rx="38" ry="15" fill="url(#o-glow)" />
                    <ellipse cy="1" rx="25" ry="9" fill="url(#o-glow)" stroke="var(--o-ring)" strokeWidth="2" />
                  </>
                )}
                {stage > 0 && (
                  <g key={stage} className={growth[date] ? 'island-growing' : undefined}><Plant date={date} stage={stage} /></g>
                )}
              </g>
              <circle className="island-touch" cx={x} cy={y - 20} r="36" />
            </Link>
          )
        })}
      </svg>
    </div>
  )
}

/** Mali otok u prikazu godine, bez sitne trave i dodira na pojedini dan. */
export const SmallIsland = ({ days, grown }: { days: DateStr[]; grown: Grown }) => (
  <svg className="block w-full px-[5px] pt-1" viewBox="0 -22 940 678" aria-hidden="true">
    <use href="#o-land" />
    {backToFront(days).map(({ date, x, y }) => {
      const stage = grown[date]
      return stage && (
        <g key={date} transform={`translate(${x} ${y}) scale(${round(depth(y) * 12.5) / 10})`}><Plant date={date} stage={stage} small /></g>
      )
    })}
  </svg>
)

const STARS = (() => {
  const random = randomFrom(17)
  return Array.from({ length: 46 }, () => ({ cx: round(random() * 1000), cy: round(random() * 400), r: round(.6 + random() * 1.1), opacity: round(.3 + random() * .6) }))
})()
const CLOUDS = [[36, 44, .9, .55], [828, 70, .8, .5], [-40, 300, 1.3, .5], [850, 318, 1.35, .55], [180, 398, .8, .35], [690, 410, .9, .35]]

const Sky = () => (
  <svg className="absolute inset-0 size-full" viewBox="0 0 1000 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g fill="var(--o-star)">{STARS.map((star, i) => <circle key={i} {...star} />)}</g>
    {CLOUDS.map(([x, y, scale, opacity]) => (
      <use key={x} href="#o-cloud" transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity} />
    ))}
  </svg>
)
