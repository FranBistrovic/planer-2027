import type { ReactNode } from 'react'
import type { PaidTrip, Shade, Wish } from '../../data/types'
import { coverArt } from '../../domain/books'
import { formatEuro } from '../../domain/money'
import { tripDates } from '../../domain/wishes'
import { Icon } from '../../ui/icons'

const ART: Record<Wish['kind'], ReactNode[]> = {
  travel: [
    <><circle cx="112" cy="24" r="11" /><path d="M0 42q19-8 38 0t38 0 38 0 38 0M0 51q19-8 38 0t38 0 38 0 38 0M0 60q19-8 38 0t38 0 38 0 38 0" /></>,
    <><path d="M0 72L42 26l22 26 28-38 58 58M80 30l12 8 10-8" /><circle className="is-filled" cx="28" cy="20" r="4" /></>,
    <><path d="M46 34q22-24 48-12t34-2" strokeDasharray="1 5" /><circle cx="44" cy="37" r="3" /><path d="M146 10L122 18l9 4 4 9z" /></>,
  ],
  thing: [
    <><circle cx="66" cy="32" r="13" /><circle cx="66" cy="32" r="22" /><circle cx="66" cy="32" r="31" /><circle cx="66" cy="32" r="40" /></>,
    <path d="M40 24h40v32H40zM36 16h48v8H36zM60 16v40M60 16c-9 0-13-3-12-7 2-5 10-4 12 7 2-11 10-12 12-7 1 4-3 7-12 7" />,
    <><path d="M66 8q3 19 22 22-19 3-22 22-3-19-22-22 19-3 22-22zM28 14q1.500 8 9 9-7.500 1.500-9 9-1.500-7.500-9-9 7.500-1 9-9z" /><circle className="is-filled" cx="34" cy="50" r="2" /></>,
    <path d="M0 40q25-30 50 0t50 0M0 28q25-30 50 0t50 0M0 52q25-30 50 0t50 0" />,
  ],
}

interface Props {
  kind: Wish['kind']
  /** Određuje i crtež, pa ista želja uvijek ima isti. */
  title: string
  shade: Shade
  /** Adresa vlastite slike; bez nje je pločica u nijansi, s crtežom. */
  image?: string
  priceCents?: number
  fulfilled?: boolean
  /** Uplaćeno putovanje umjesto cijene želje prikazuje datume i plaćenu cijenu. */
  paid?: PaidTrip
  /** Samo crtež, bez teksta. */
  blank?: boolean
}

/** Ukras: naslov, cijenu i oznaku uvijek nosi i naziv poveznice ili tekst uz pločicu. */
export function WishTile({ kind, title, shade, image, priceCents, fulfilled, paid, blank }: Props) {
  const cents = paid ? paid.cents : priceCents
  const dates = paid && tripDates(paid)
  return (
    <span
      aria-hidden="true"
      className={`wish-tile is-${kind} ${image ? 'has-photo' : ''}`}
      style={image ? undefined : { background: `var(--n${shade})`, color: `var(--g${shade})` }}
    >
      {image ? <img src={image} alt="" className="wish-photo" /> : (
        <svg className="wish-art" viewBox={kind === 'travel' ? '0 0 150 100' : '0 0 100 100'} preserveAspectRatio="xMidYMin slice">
          {ART[kind][coverArt(title, ART[kind].length)]}
        </svg>
      )}
      {!blank && (
        // Podloga u boji pločice drži crtež izvan teksta, koliko god redaka imao.
        <span className="wish-caption" style={image ? undefined : { background: `linear-gradient(transparent, var(--n${shade}) 20px)` }}>
          <span className="wish-title">{title}</span>
          {(dates || cents !== undefined) && (
            <span className="wish-price">
              {dates && <span>{dates}</span>}
              {cents !== undefined && <span>{formatEuro(cents)}</span>}
            </span>
          )}
        </span>
      )}
      {(paid || fulfilled) && (
        <span className="wish-badges">
          {paid && <span className="wish-badge"><Icon name="wallet" className="size-4 text-accent" />Uplaćeno</span>}
          {fulfilled && <span className="wish-badge"><Icon name="check" className="size-4 text-accent" />Ostvareno</span>}
        </span>
      )}
    </span>
  )
}
