import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useDeals } from '../../data/deals'
import type { Deal, Wish } from '../../data/types'
import { useWishes, useWishImages, wishExists } from '../../data/wishes'
import type { DateStr } from '../../domain/dates'
import { formatEuro } from '../../domain/money'
import { paidTrip, sortWishes, tripDates } from '../../domain/wishes'
import { Button } from '../../ui/Button'
import { EmptyButton } from '../../ui/EmptyButton'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { storedUrl } from '../../ui/imageUrl'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { nextShade } from '../../ui/ShadeChoices'
import { useToday } from '../../ui/useToday'
import { DealDialog, Deals, type DealTarget } from './Deals'
import { KINDS } from './kinds'
import { WishDialog, type WishTarget } from './WishDialog'
import { WishScreen } from './WishScreen'
import { WishTile } from './WishTile'

export function WishesScreen() {
  const { id } = useParams()
  const today = useToday()
  const wishes = useWishes()
  const images = useWishImages()
  const deals = useDeals()
  // Slike se čekaju, da se umjesto njih nakratko ne pojavi crtež.
  if (!wishes || !images || !deals) return <ScreenHeader title="Želje" />

  const image = (wishId: string) => storedUrl(`zelja-${wishId}`, images.get(wishId))
  if (id === undefined) return <Board wishes={wishes} deals={deals} image={image} today={today} />
  const wish = wishes.find((w) => w.id === id)
  if (!wish) return <Missing key={id} id={id} />
  return <WishScreen key={id} wish={wish} image={image(id)} today={today} />
}

/** Popis zna kasniti za bazom, npr. kad je brisanje poništeno na drugom ekranu, pa se na ploču vraća tek nakon provjere. */
function Missing({ id }: { id: string }) {
  const navigate = useNavigate()
  useEffect(() => {
    let active = true
    void wishExists(id).then((exists) => { if (active && !exists) navigate('/zelje', { replace: true }) })
    return () => { active = false }
  }, [id, navigate])
  return <ScreenHeader title="Želje" />
}

/** Mjesto na ploči ostaje pri povratku sa želje. */
let keptScroll = 0

interface BoardProps {
  wishes: Wish[]
  deals: Deal[]
  image: (wishId: string) => string | undefined
  today: DateStr
}

function Board({ wishes, deals, image, today }: BoardProps) {
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const [target, setTarget] = useState<DealTarget>()
  const [adding, setAdding] = useState<WishTarget>()
  useLayoutEffect(() => {
    scrollTo(0, keptScroll)
    keptScroll = 0
  }, [])

  // Dogovor otvoren s Početne ili iz Kalendara: adresa se zatim čisti, da ga povratak ne otvori ponovno.
  const linked = search.get('dogovor')
  const found = linked ? deals.find((d) => d.id === linked) : undefined
  useEffect(() => {
    if (!found) return
    setTarget(found)
    navigate('/zelje', { replace: true })
  }, [found, navigate])

  const add = (kind: Wish['kind']) => setAdding({ kind, shade: nextShade(wishes.length) })
  const buttons = (
    <div className="wish-actions flex gap-2">
      {KINDS.map(({ kind, one, add: label }) => (
        <Button key={kind} variant="primary" aria-label={label} className="grid-flow-col gap-[7px] px-3.5 text-[15px]" onClick={() => add(kind)}>
          <Icon name="plus" className="size-[18px]" />{one}
        </Button>
      ))}
      <Button variant="primary" aria-label="Dodaj dogovor" className="grid-flow-col gap-[7px] px-3.5 text-[15px]" onClick={() => setTarget('new')}>
        <Icon name="plus" className="size-[18px]" />Dogovor
      </Button>
    </div>
  )
  const filled = wishes.length > 0 || deals.length > 0

  return (
    <>
      <header className="phone-stack flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <h1 className="text-[31px] tracking-[-.022em]">Želje</h1>
        {filled && buttons}
      </header>
      {filled ? KINDS.map(({ kind, name, icon, hint }) => {
        const part = sortWishes(wishes.filter((w) => w.kind === kind))
        return (
          <GlassCard key={kind} aria-labelledby={kind} className="p-4">
            <h2 id={kind} className="mb-3 px-1 text-[23px]">{name}</h2>
            {part.length ? (
              <ul className={`wish-board is-${kind}`}>
                {part.map((wish) => (
                  <li key={wish.id}>
                    <Link to={`/zelje/${wish.id}`} onClick={() => { keptScroll = scrollY }} aria-label={describe(wish)} className="block rounded-group active:opacity-90">
                      <WishTile {...wish} image={image(wish.id)} fulfilled={!!wish.fulfilledDate} paid={paidTrip(wish)} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyButton icon={icon} title={hint} text="Dodaj prvu želju" onClick={() => add(kind)} />
            )}
          </GlassCard>
        )
      }) : (
        <GlassCard className="grid flex-1 content-center justify-items-center gap-3 px-6 py-10 text-center">
          <div className="empty-wishes">
            <WishTile blank kind="thing" title="a" shade={5} />
            <WishTile blank kind="travel" title="b" shade={2} />
            <WishTile blank kind="thing" title="d" shade={4} />
          </div>
          <h2 className="text-[23px]">Ploča čeka prvu želju</h2>
          <p className="max-w-[430px] text-muted">
            Dodaj mjesto koje želiš vidjeti, stvar koju želiš imati ili dogovor. Dovoljan je naslov, a sliku možeš dodati i kasnije.
          </p>
          <div className="mt-1.5">{buttons}</div>
        </GlassCard>
      )}
      {filled && <Deals deals={deals} today={today} onAdd={() => setTarget('new')} onOpen={setTarget} />}
      <DealDialog target={target} deals={deals} onClose={() => setTarget(undefined)} />
      <WishDialog target={adding} onClose={() => setAdding(undefined)} />
    </>
  )
}

function describe(wish: Wish) {
  const paid = paidTrip(wish)
  const cents = paid ? paid.cents : wish.priceCents
  return [wish.title, paid && 'uplaćeno', paid && tripDates(paid), cents !== undefined && formatEuro(cents), wish.fulfilledDate && 'ostvareno'].filter(Boolean).join(', ')
}
