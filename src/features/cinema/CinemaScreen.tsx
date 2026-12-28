import { useLayoutEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { usePosters, useWatched } from '../../data/cinema'
import type { Watched } from '../../data/types'
import { latest, matchesWatched, seasonName, watchedByYear, watchedInYear } from '../../domain/cinema'
import { formatFull, type DateStr } from '../../domain/dates'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { storedUrl } from '../../ui/imageUrl'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { SearchField } from '../../ui/SearchField'
import { nextShade } from '../../ui/ShadeChoices'
import { useToday } from '../../ui/useToday'
import { PLACES, PosterCover } from './PosterCover'
import { WatchedDialog } from './WatchedDialog'
import { WatchedScreen } from './WatchedScreen'

export function CinemaScreen() {
  const { id } = useParams()
  const today = useToday()
  const all = useWatched()
  const posters = usePosters()
  // Slike se čekaju, da se umjesto njih nakratko ne pojave nacrtani plakati.
  if (!all || !posters) return <ScreenHeader title="Kino" />

  const image = (watchedId: string) => storedUrl(`plakat-${watchedId}`, posters.get(watchedId))
  if (id === undefined) return <Collection all={all} image={image} today={today} />
  const item = all.find((w) => w.id === id)
  if (!item) return <Navigate to="/kino" replace />
  return <WatchedScreen key={id} item={item} all={all} image={image(id)} today={today} />
}

/** Pretraga, filtar i mjesto u zbirci ostaju pri povratku s detalja. */
const kept: { query: string; filter?: Watched['kind']; scroll: number } = { query: '', scroll: 0 }

const FILTERS: [value: Watched['kind'] | undefined, label: string][] = [[undefined, 'Sve'], ['film', 'Filmovi'], ['series', 'Serije']]
const plus = 'grid-flow-col gap-[7px] px-3.5 text-[15px]'

function Collection({ all, image, today }: { all: Watched[]; image: (id: string) => string | undefined; today: DateStr }) {
  const [query, setQuery] = useState(kept.query)
  const [filter, setFilter] = useState(kept.filter)
  const [adding, setAdding] = useState(false)
  useLayoutEffect(() => {
    scrollTo(0, kept.scroll)
    kept.scroll = 0
  }, [])
  const dialog = <WatchedDialog target={adding ? { shade: nextShade(all.length) } : undefined} all={all} today={today} onClose={() => setAdding(false)} />

  if (!all.length) {
    return (
      <>
        <ScreenHeader title="Kino" />
        <GlassCard className="grid flex-1 content-center justify-items-center gap-3 px-6 py-10 text-center">
          <div className="empty-posters">
            {/* Naslovi se ne vide; određuju samo crtež. */}
            {([[5, 'c'], [1, 'f'], [3, 'd']] as const).map(([shade, title]) => <PosterCover key={shade} blank kind="film" title={title} shade={shade} image={undefined} />)}
          </div>
          <h2 className="text-[23px]">Svjetla se gase, zbirka počinje</h2>
          <p className="max-w-[430px] text-muted">Dodaj film ili seriju koju pamtiš. Dovoljan je naslov, a plakat nastaje sam.</p>
          <Button variant="primary" className={`mt-1.5 ${plus}`} onClick={() => setAdding(true)}><Icon name="plus" className="size-[18px]" />Dodaj prvi naslov</Button>
        </GlassCard>
        {dialog}
      </>
    )
  }

  const year = today.slice(0, 4)
  const searching = !!query.trim()
  const shown = all.filter((w) => (!filter || w.kind === filter) && matchesWatched(w, query))
  return (
    <>
      <header className="flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <div>
          <h1 className="text-[31px] tracking-[-.022em]">Kino</h1>
          <p className="mt-0.5 text-[15px] text-muted">Pogledano u {year}.: {watchedInYear(all, year)}</p>
        </div>
        <Button variant="primary" aria-label="Dodaj film ili seriju" className={plus} onClick={() => setAdding(true)}>
          <Icon name="plus" className="size-[18px]" />Dodaj
        </Button>
      </header>

      <div className="phone-stack flex gap-2.5">
        <SearchField label="Pretraži kino" placeholder="Naslov ili ime" value={query} onChange={(value) => setQuery(kept.query = value)} className="min-w-0 flex-1" />
        <div role="group" aria-label="Prikaži" className="flex flex-none gap-1 rounded-group bg-active p-1">
          {FILTERS.map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(kept.filter = value)}
              className="min-h-11 rounded-button px-[15px] text-[15px] font-[550] whitespace-nowrap aria-pressed:bg-accent aria-pressed:text-on-accent"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <GlassCard aria-label="Zbirka" className="p-4">
        {!shown.length && (
          <p role="status" className="p-1 text-muted">
            {searching ? `Nema naslova za „${query.trim()}“${filter ? ' u ovom izboru' : ''}.` : filter === 'film' ? 'Još nema filmova.' : 'Još nema serija.'}
          </p>
        )}
        {watchedByYear(shown).map(({ year, items }) => {
          const name = year ? `${year}.` : 'Bez datuma'
          return (
            <section key={name} aria-label={name} className="not-first-of-type:mt-6">
              <h2 className="px-1 pb-2.5 text-[18px]">{name}</h2>
              <ul className="posters">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link to={`/kino/${item.id}`} onClick={() => { kept.scroll = scrollY }} aria-label={describe(item)} className="block rounded-[14px]">
                      <PosterCover title={item.title} shade={item.shade} kind={item.kind} place={item.place} image={image(item.id)} {...latest(item)} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </GlassCard>
      {dialog}
    </>
  )
}

function describe(item: Watched) {
  const { season, watchedDate, rating } = latest(item)
  return [
    item.title,
    item.kind === 'film' ? 'film' : 'serija',
    season && seasonName({ number: season }),
    rating && `ocjena ${rating} od 5`,
    item.place && PLACES[item.place].name.toLowerCase(),
    watchedDate && formatFull(watchedDate),
  ].filter(Boolean).join(', ')
}
