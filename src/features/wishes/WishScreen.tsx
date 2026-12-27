import { useLayoutEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Wish } from '../../data/types'
import { deleteWish, setFulfilled } from '../../data/wishes'
import { formatFull, type DateStr } from '../../domain/dates'
import { formatEuro } from '../../domain/money'
import { paidTrip, siteName, tripDates, tripNights } from '../../domain/wishes'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { withUndo } from '../../ui/toast'
import { KINDS } from './kinds'
import { PaidDialog } from './PaidDialog'
import { WishDialog } from './WishDialog'
import { WishTile } from './WishTile'

const small = 'grid-flow-col gap-[7px] px-3.5 text-[15px]'

export function WishScreen({ wish, image, today }: { wish: Wish; image: string | undefined; today: DateStr }) {
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [paying, setPaying] = useState(false)
  // Vitičaste zagrade su nužne: `scrollTo` negdje vraća Promise, a React bi ga uzeo za čišćenje.
  useLayoutEffect(() => { scrollTo(0, 0) }, [])

  const { title, note, url, priceCents, fulfilledDate } = wish
  const paid = paidTrip(wish)
  const dates = paid && tripDates(paid)
  const nights = paid && tripNights(paid)
  const { name, icon } = KINDS.find((k) => k.kind === wish.kind)!
  const mark = () => withUndo(
    setFulfilled(wish.id, fulfilledDate ? undefined : today), (undo) => undo, () => (fulfilledDate ? 'Oznaka je uklonjena' : 'Želja je ostvarena'))
  const remove = async () => {
    if (await withUndo(deleteWish(wish.id), (undo) => undo, () => 'Želja je obrisana')) navigate('/zelje', { replace: true })
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2.5">
        <Link to="/zelje" className="flex min-h-11 items-center gap-1 rounded-button pr-3 pl-1 font-[550] active:bg-active">
          <Icon name="left" className="size-[22px] text-accent" />Želje
        </Link>
        <div className="flex gap-2">
          <Button className={small} onClick={() => setEditing(true)}><Icon name="pen" className="size-[18px] text-accent" />Uredi</Button>
          <Button className={small} onClick={() => void remove()}><Icon name="trash" className="size-[18px] text-accent" />Obriši</Button>
        </div>
      </div>

      <div className={`wish-page ${image ? 'has-photo' : ''}`}>
        {image && <div className="glass-still p-2.5"><img src={image} alt="" className="wish-photo" /></div>}
        <GlassCard aria-label="Želja" className="wish-info">
          {!image && <WishTile blank kind={wish.kind} title={title} shade={wish.shade} />}
          <div className="flex min-w-0 flex-col items-start">
            <p className="mb-1.5 flex items-center gap-1.5 text-[15px] text-muted"><Icon name={icon} className="size-[18px]" />{name}</p>
            <h1 className="max-w-full text-[29px] tracking-[-.02em] wrap-anywhere">{title}</h1>
            <dl className="grid gap-3.5 pt-3.5 empty:hidden">
              {paid && (
                <div>
                  <dt className="text-[15px] text-muted">Uplaćeno</dt>
                  <dd className="text-[22px] font-semibold tabular-nums">{paid.cents === undefined ? 'Bez upisane cijene' : formatEuro(paid.cents)}</dd>
                </div>
              )}
              {dates && (
                <div>
                  <dt className="text-[15px] text-muted">Datumi</dt>
                  <dd className="mt-0.5 font-[550] tabular-nums">{[dates, nights].filter(Boolean).join(', ')}</dd>
                </div>
              )}
              {priceCents !== undefined && (
                <div>
                  <dt className="text-[15px] text-muted">{paid ? 'Početna cijena' : 'Cijena'}</dt>
                  <dd className={paid ? 'mt-0.5 font-[550] tabular-nums' : 'text-[22px] font-semibold tabular-nums'}>{formatEuro(priceCents)}</dd>
                </div>
              )}
              {note && (
                <div>
                  <dt className="text-[15px] text-muted">Bilješka</dt>
                  <dd className="mt-0.5 leading-[1.5] wrap-anywhere whitespace-pre-line">{note}</dd>
                </div>
              )}
              {fulfilledDate && (
                <div>
                  <dt className="text-[15px] text-muted">Ostvareno</dt>
                  <dd className="mt-0.5 font-[550]">{formatFull(fulfilledDate)}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex max-w-full flex-wrap gap-2">
              {wish.kind === 'travel' && (
                <Button className={small} onClick={() => setPaying(true)}>
                  <Icon name="wallet" className="size-[18px] text-accent" />{paid ? 'Uredi uplatu' : 'Uplaćeno'}
                </Button>
              )}
              <Button variant={fulfilledDate ? 'quiet' : 'primary'} className={small} onClick={() => void mark()}>
                <Icon name={fulfilledDate ? 'undo' : 'check'} className={`size-[18px] ${fulfilledDate ? 'text-accent' : ''}`} />
                {fulfilledDate ? 'Ukloni „Ostvareno“' : 'Ostvareno'}
              </Button>
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 max-w-full items-center gap-[7px] rounded-button bg-fill px-3.5 text-[15px] font-[550] shadow-hairline active:bg-active"
                >
                  <Icon name="external" className="size-[18px] text-accent" />
                  <span className="sr-only">Otvori stranicu </span>
                  <span className="truncate">{siteName(url)}</span>
                </a>
              )}
            </div>
          </div>
        </GlassCard>
      </div>
      <WishDialog target={editing ? wish : undefined} image={image} today={today} onClose={() => setEditing(false)} />
      <PaidDialog open={paying} wish={wish} onClose={() => setPaying(false)} />
    </>
  )
}
