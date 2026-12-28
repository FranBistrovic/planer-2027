import type { ReactNode } from 'react'
import type { Watched } from '../../data/types'
import { coverArt } from '../../domain/books'
import { seasonName } from '../../domain/cinema'
import { softHyphens } from '../../domain/hyphens'
import { Icon } from '../../ui/icons'

/** Crteži uz naslov; sve je iznad y = 76, da crte ne prolaze ispod teksta. */
const ART: ReactNode[] = [
  // Projektor i snop svjetla
  <><path d="M26 42L104 10v64L26 54z" /><path d="M26 46l78-14M26 50l78 4" /><rect x="10" y="40" width="16" height="17" rx="3" /><circle cx="13" cy="31" r="6" /><circle cx="25" cy="31" r="4.5" /></>,
  // Mjesec nad gradom
  <><circle cx="34" cy="22" r="13" /><path d="M-2 74V52h15V42h14v15h11V34h16v24h11V46h14v13h10V50h13v24z" /><path d="M20 49h2M20 56h2M44 42h4M44 49h4M71 53h2" /></>,
  // Filmska vrpca
  <><path d="M-6 46Q26 0 54 26T108 4M-6 72Q26 26 54 52t54-22" /><path d="M8 33l5 21M22 21l3 23M37 17l-1 24M53 25l-5 23M70 32l-1 24M86 26l5 22" /></>,
  // Zastor
  <><path d="M-2 6h104M10 6q2 38-12 62M24 6q2 44-20 68M38 6q-2 32-22 52M90 6q-2 38 12 62M76 6q-2 44 20 68M62 6q2 32 22 52" /><path d="M10 6q14 13 28 0M38 6q12 11 24 0M62 6q14 13 28 0" /></>,
  // Kokice
  <><path d="M30 40h40l-6 34H36zM43 40l2 34M57 40l-2 34" /><path d="M30 40c-7-3-5-13 3-12 0-8 11-10 14-4 4-7 15-4 14 4 9-2 13 9 9 12" /><path d="M41 33q4-4 7 0M54 32q3-4 7-1" /></>,
  // Kolut
  <><circle cx="50" cy="42" r="31" /><circle cx="50" cy="42" r="4" /><circle cx="50" cy="25" r="7" /><circle cx="50" cy="59" r="7" /><circle cx="33" cy="42" r="7" /><circle cx="67" cy="42" r="7" /></>,
  // Klapa
  <><rect x="20" y="36" width="60" height="38" rx="4" /><path d="M20 36L17 25l58-15 3 11zM32 21l7 9M47 17l7 9M62 13l7 9M20 48h60" /></>,
]

/** Prijelom samo u riječima koje same ne stanu u redak. */
const breakLong = (title: string) => title.replace(/\p{L}{12,}/gu, softHyphens)

export const PLACES = { cinema: { name: 'U kinu', icon: 'ticket' }, home: { name: 'Doma', icon: 'home' } } as const

/** Dulji naslovi pišu se sitnije. */
const LONG = 22
const FIVE = [1, 2, 3, 4, 5]

interface Props extends Pick<Watched, 'title' | 'shade' | 'kind' | 'rating' | 'place'> {
  season?: number
  image: string | undefined
  /** Bez teksta, kad on već stoji pokraj. */
  blank?: boolean
}

/** Ukras: isti podaci stoje u nazivu poveznice ili uz plakat. */
export function PosterCover({ title, shade, kind, season, rating, place, image, blank }: Props) {
  return (
    <span aria-hidden="true" className={`poster ${image ? 'has-photo' : ''}`} style={{ background: `var(--n${shade})`, color: `var(--g${shade})` }}>
      {image ? <img src={image} alt="" className="poster-photo" /> : <svg className="poster-art" viewBox="0 0 100 76">{ART[coverArt(title, ART.length)]}</svg>}
      {place && <span className="poster-badge"><Icon name={PLACES[place].icon} className="size-[17px]" /></span>}
      {!blank && (
        <span className="poster-caption">
          <span className={`poster-title ${title.length > LONG ? 'is-long' : ''}`}>{breakLong(title)}</span>
          {kind === 'series' && <span className="poster-season">{season ? seasonName({ number: season }) : 'Serija'}</span>}
          {!!rating && <span className="poster-stars">{FIVE.map((n) => <Icon key={n} name="star" className={n <= rating ? 'fill-current' : ''} />)}</span>}
        </span>
      )}
    </span>
  )
}
