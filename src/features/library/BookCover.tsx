import type { ReactNode } from 'react'
import type { CoverImage } from '../../data/books'
import type { Cover, Shade } from '../../data/types'
import { coverArt } from '../../domain/books'

const ART: ReactNode[] = [
  <><circle cx="70" cy="34" r="15" /><path d="M0 62q25-12 50 0t50 0M0 72q25-12 50 0t50 0M0 82q25-12 50 0t50 0" /></>,
  <><path d="M0 90L30 48l18 24 20-34 32 44v8zM0 90h100" /><circle className="is-filled" cx="24" cy="26" r="5" /></>,
  <path d="M50 90a14 14 0 010-28 14 14 0 010 28M22 90a28 28 0 0156 0M10 90a40 40 0 0180 0M-2 90a52 52 0 01104 0" />,
  <path d="M50 90V24M50 74q-24-2-28-26 26 2 28 26M50 56q22-4 26-26-24 2-26 26M50 40q-14-4-16-18 14 4 16 18" />,
  <>
    <path d="M62 30a22 22 0 1016 36 18 18 0 01-16-36z" />
    <g className="is-filled"><circle cx="24" cy="30" r="1.8" /><circle cx="34" cy="62" r="1.4" /><circle cx="84" cy="24" r="1.5" /><circle cx="18" cy="78" r="1.5" /></g>
  </>,
  <path d="M20 90V46h16v44M36 90V34h14v56M50 90V54h18v36M68 90l10-46 14 3-9 43M20 58h16M50 66h18" />,
]

/** Duži naslov dobiva manja slova. */
const LONG = 22

interface Props {
  title: string
  author?: string
  shade: Shade
  /** Adresa vlastite slike; bez nje se korice crtaju iz naslova i nijanse. */
  image?: string
  /** Samo crtež, bez teksta. */
  blank?: boolean
}

/** Ukras: naslov i autora uvijek nosi tekst ili naziv gumba uz korice. */
export function BookCover({ title, author, shade, image, blank }: Props) {
  return (
    <span aria-hidden="true" className="cover" style={{ background: `var(--n${shade})`, color: `var(--g${shade})` }}>
      {image ? <img src={image} alt="" className="cover-photo" /> : (
        <>
          <svg className="cover-art" viewBox="0 0 100 92">{ART[coverArt(title, ART.length)]}</svg>
          {!blank && (
            <span className="cover-text">
              <span className={`cover-title ${title.length > LONG ? 'is-long' : ''}`}>{title}</span>
              {author && <span className="cover-author">{author}</span>}
            </span>
          )}
        </>
      )}
    </span>
  )
}

export const imageUrl = ({ data, mime }: CoverImage) => URL.createObjectURL(new Blob([data], { type: mime }))

const urls = new Map<string, { updatedAt: number; url: string }>()

/** Adresa spremljene slike. Ista slika uvijek dobiva istu, pa se pri povratku na ekran ne učitava ponovno. */
export function coverUrl(cover: Cover | undefined): string | undefined {
  if (!cover) return undefined
  const known = urls.get(cover.bookId)
  if (known?.updatedAt === cover.updatedAt) return known.url
  if (known) URL.revokeObjectURL(known.url)
  const url = imageUrl(cover)
  urls.set(cover.bookId, { updatedAt: cover.updatedAt, url })
  return url
}
