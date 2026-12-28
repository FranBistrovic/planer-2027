import { useLayoutEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { setFilmRating, setWatchedImpression } from '../../data/cinema'
import type { Watched } from '../../data/types'
import { latest } from '../../domain/cinema'
import { formatFull, type DateStr } from '../../domain/dates'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { ImpressionArea } from '../../ui/ImpressionArea'
import { saved } from '../../ui/toast'
import { removeWatched } from './actions'
import { RatingField } from './fields'
import { PLACES, PosterCover } from './PosterCover'
import { Seasons } from './Seasons'
import { WatchedDialog } from './WatchedDialog'

const small = 'grid-flow-col gap-[7px] px-3.5 text-[15px]'

interface Props {
  item: Watched
  all: Watched[]
  image: string | undefined
  today: DateStr
}

export function WatchedScreen({ item, all, image, today }: Props) {
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  // Vitičaste zagrade su nužne: `scrollTo` negdje vraća Promise, a React bi ga uzeo za čišćenje.
  useLayoutEffect(() => { scrollTo(0, 0) }, [])

  const facts = [
    ['Gledano', item.watchedDate && formatFull(item.watchedDate)],
    ['Gdje', item.place && PLACES[item.place].name],
    ['S kim', item.alone ? 'Sama' : item.companions && new Intl.ListFormat('hr').format(item.companions)],
  ].filter(([, value]) => value)
  return (
    <>
      <div className="flex items-center justify-between gap-2.5">
        <Link to="/kino" className="flex min-h-11 items-center gap-1 rounded-button pr-3 pl-1 font-[550] active:bg-active">
          <Icon name="left" className="size-[22px] text-accent" />Kino
        </Link>
        <div className="flex gap-2">
          <Button className={small} onClick={() => setEditing(true)}><Icon name="pen" className="size-[18px] text-accent" />Uredi</Button>
          <Button className={small} onClick={async () => { if (await removeWatched(item)) navigate('/kino', { replace: true }) }}>
            <Icon name="trash" className="size-[18px] text-accent" />Obriši
          </Button>
        </div>
      </div>

      <GlassCard aria-label="Gledanje" className="watched-page">
        <PosterCover title={item.title} shade={item.shade} kind={item.kind} season={latest(item).season} image={image} blank={!!image} />
        <div className="min-w-0">
          <p className="text-[15px] text-muted">{item.kind === 'film' ? 'Film' : 'Serija'}</p>
          <h1 className="mt-0.5 text-[31px] tracking-[-.02em] wrap-anywhere">{item.title}</h1>
          {item.seasons ? <Seasons item={item} today={today} /> : (
            <div className="mt-4"><RatingField rating={item.rating} onChange={(rating) => void saved(setFilmRating(item.id, rating))} /></div>
          )}
          {!!facts.length && (
            <dl className="mt-3 flex flex-wrap gap-x-9 gap-y-3">
              {facts.map(([name, value]) => (
                <div key={name}>
                  <dt className="text-[15px] text-muted">{name}</dt>
                  <dd className="mt-0.5 font-[550] wrap-anywhere">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <h2 id="dojam" className="mt-5 mb-1.5 border-t border-hair pt-4 text-[19px]">Dojam</h2>
          <ImpressionArea
            key={item.id}
            labelledBy="dojam"
            placeholder="Što želiš zapamtiti?"
            stored={item.impression ?? ''}
            onSave={(text) => setWatchedImpression(item.id, text)}
          />
        </div>
      </GlassCard>
      <WatchedDialog target={editing ? item : undefined} all={all} image={image} today={today} onClose={() => setEditing(false)} />
    </>
  )
}
