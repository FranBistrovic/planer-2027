import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Wish } from '../../data/types'
import { useWishes, useWishImages, wishExists } from '../../data/wishes'
import { formatEuro } from '../../domain/money'
import { paidTrip, sortWishes, tripDates } from '../../domain/wishes'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { storedUrl } from '../../ui/imageUrl'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { nextShade } from '../../ui/ShadeChoices'
import { useToday } from '../../ui/useToday'
import { KINDS } from './kinds'
import { WishDialog, type WishTarget } from './WishDialog'
import { WishScreen } from './WishScreen'
import { WishTile } from './WishTile'

export function WishesScreen() {
  const { id } = useParams()
  const today = useToday()
  const wishes = useWishes()
  const images = useWishImages()
  // Slike se čekaju, da se umjesto njih nakratko ne pojavi crtež.
  if (!wishes || !images) return <ScreenHeader title="Želje" />

  const image = (wishId: string) => storedUrl(`zelja-${wishId}`, images.get(wishId))
  if (id === undefined) return <Board wishes={wishes} image={image} />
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

function Board({ wishes, image }: { wishes: Wish[]; image: (wishId: string) => string | undefined }) {
  const [adding, setAdding] = useState<WishTarget>()
  useLayoutEffect(() => {
    scrollTo(0, keptScroll)
    keptScroll = 0
  }, [])

  const add = (kind: Wish['kind']) => setAdding({ kind, shade: nextShade(wishes.length) })
  const buttons = (
    <div className="flex gap-2">
      {KINDS.map(({ kind, one, add: label }) => (
        <Button key={kind} variant="primary" aria-label={label} className="grid-flow-col gap-[7px] px-3.5 text-[15px]" onClick={() => add(kind)}>
          <Icon name="plus" className="size-[18px]" />{one}
        </Button>
      ))}
    </div>
  )

  return (
    <>
      <header className="flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <h1 className="text-[31px] tracking-[-.022em]">Želje</h1>
        {!!wishes.length && buttons}
      </header>
      {wishes.length ? KINDS.map(({ kind, name, icon, hint }) => {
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
              <button
                type="button"
                onClick={() => add(kind)}
                className="flex min-h-[76px] w-full items-center gap-3 rounded-group bg-fill py-2 pr-[18px] pl-3.5 text-left shadow-hairline active:bg-active"
              >
                <span className="grid size-10 place-items-center rounded-button bg-accent text-on-accent"><Icon name={icon} /></span>
                <span className="flex-1">
                  <span className="block text-[17px] font-semibold">{hint}</span>
                  <span className="block text-[14px] text-muted">Dodaj prvu želju</span>
                </span>
                <Icon name="plus" className="size-[22px] text-accent" />
              </button>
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
            Dodaj mjesto koje želiš vidjeti ili stvar koju želiš imati. Dovoljan je naslov, a sliku možeš dodati i kasnije.
          </p>
          <div className="mt-1.5">{buttons}</div>
        </GlassCard>
      )}
      <WishDialog target={adding} onClose={() => setAdding(undefined)} />
    </>
  )
}

function describe(wish: Wish) {
  const paid = paidTrip(wish)
  const cents = paid ? paid.cents : wish.priceCents
  return [wish.title, paid && 'uplaćeno', paid && tripDates(paid), cents !== undefined && formatEuro(cents), wish.fulfilledDate && 'ostvareno'].filter(Boolean).join(', ')
}
