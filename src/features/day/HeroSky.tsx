import { skyAt, skyPoint } from '../../domain/daylight'
import { CRESCENT } from './skyArt'

/** Mjesto u postocima kartice i polumjer. */
const STARS = [
  [3, 30, 1.2], [7, 62, .9], [11, 16, 1.4], [17, 38, .9], [23, 14, 1], [29, 27, 1.3], [36, 10, .9], [43, 25, 1], [50, 12, 1.3],
  [56, 28, .9], [62, 13, 1.1], [67, 34, 1.3], [71, 60, .9], [75, 17, 1], [81, 12, 1.3], [87, 20, .9], [92, 13, 1.1], [97, 26, 1.3],
]

const Hills = ({ lit, opacity }: { lit?: boolean; opacity?: number }) => (
  <svg className="hero-hills" data-lit={lit} style={{ opacity }} viewBox="0 0 700 42" preserveAspectRatio="none">
    <path d="M0 6Q60 2 130 17T330 25T520 9T700 15V42H0Z" />
    <path d="M0 17Q90 12 190 27T400 32T590 21T700 27V42H0Z" />
  </svg>
)

/** Ukras iza pozdrava. Sunce i mjesec, za razliku od onih kod sna, nemaju ručku ni crtu luka jer se ne povlače. */
export function HeroSky({ now, orb }: { now: Date; orb: boolean }) {
  const { body, progress, dawn, dusk, day, light, stars } = skyAt(now)
  const { x, y } = skyPoint(progress)
  return (
    <div className="hero-sky" aria-hidden="true">
      <div className="hero-dawn" style={{ opacity: dawn }} />
      <div className="hero-dusk" style={{ opacity: dusk }} />
      <div className="hero-day" style={{ opacity: day }} />
      <svg className="size-full" fill="var(--sky-star)" style={{ opacity: stars }}>
        {STARS.map(([cx, cy, r]) => <circle key={cx} cx={`${cx}%`} cy={`${cy}%`} r={r} />)}
      </svg>
      {orb && (
        <div className="hero-arc">
          <svg className="hero-orb" data-body={body} viewBox="0 0 104 104" style={{ left: `${x}%`, top: `${y}%` }}>
            <defs>
              <radialGradient id="hero-glow">
                <stop stopColor="var(--sky-star)" stopOpacity=".5" />
                <stop offset=".45" stopColor="var(--sky-star)" stopOpacity=".15" />
                <stop offset="1" stopColor="var(--sky-star)" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* Tik uz obzor sjaj nestaje, pa smjena sunca i mjeseca nema skoka. */}
            <circle cx="52" cy="52" r="52" fill="url(#hero-glow)" opacity={(body === 'sun' ? 1 : .55) * Math.min(1, (100 - y) / 30)} />
            {body === 'sun' ? (
              <>
                <circle cx="52" cy="52" r="15" fill="var(--sun-halo)" />
                <circle cx="52" cy="52" r="10.4" fill="var(--sun)" />
              </>
            ) : <path transform="translate(30.8 31.2) scale(1.18)" d={CRESCENT} fill="var(--moon)" />}
          </svg>
        </div>
      )}
      <Hills />
      <Hills lit opacity={light} />
    </div>
  )
}
