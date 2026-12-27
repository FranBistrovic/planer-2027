import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { setImpression, setRating } from '../../data/books'
import type { Book, BookPages } from '../../data/types'
import { sumPages } from '../../domain/books'
import { formatFull, type DateStr } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { saved } from '../../ui/toast'
import { finish, removeBook } from './actions'
import { BookCover } from './BookCover'
import { BookDialog } from './BookDialog'
import { EntryDialog } from './EntryDialog'
import { PagesDialog } from './PagesDialog'
import { Progress } from './Progress'
import { QuoteDialog } from './QuoteDialog'
import { relativeDay } from './relativeDay'
import { RatingInput } from './Stars'

const small = 'grid-flow-col gap-[7px] px-3.5 text-[15px]'

export function BookScreen({ book, pages, image, today }: { book: Book; pages: BookPages[]; image: string | undefined; today: DateStr }) {
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'edit' | 'pages'>()
  const [entry, setEntry] = useState<BookPages>()
  const [quote, setQuote] = useState<number | 'new'>()
  // Vitičaste zagrade su nužne: `scrollTo` negdje vraća Promise, a React bi ga uzeo za čišćenje.
  useLayoutEffect(() => { scrollTo(0, 0) }, [])

  const read = sumPages(pages)
  const newest = [...pages].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  return (
    <>
      <div className="flex items-center justify-between gap-2.5">
        <Link to="/knjiznica" className="flex min-h-11 items-center gap-1 rounded-button pr-3 pl-1 font-[550] active:bg-active">
          <Icon name="left" className="size-[22px] text-accent" />Knjižnica
        </Link>
        <div className="flex gap-2">
          <Button className={small} onClick={() => setDialog('edit')}><Icon name="pen" className="size-[18px] text-accent" />Uredi</Button>
          <Button className={small} onClick={async () => { if (await removeBook(book)) navigate('/knjiznica', { replace: true }) }}>
            <Icon name="trash" className="size-[18px] text-accent" />Obriši
          </Button>
        </div>
      </div>

      <div className="book-page">
        <GlassCard aria-label="Knjiga" className="book-lead">
          <BookCover title={book.title} author={book.author} shade={book.coverShade} image={image} />
          <div className="flex min-w-0 flex-col items-start">
            <h1 className="text-[29px] tracking-[-.02em] wrap-anywhere">{book.title}</h1>
            {book.author && <p className="mt-1 text-[17px] text-muted">{book.author}</p>}
            {book.status === 'reading' ? (
              <>
                <Progress book={book} read={read} className="mt-auto pt-3" />
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <Button variant="primary" aria-label="Dodaj stranice" className={small} onClick={() => setDialog('pages')}>
                    <Icon name="plus" className="size-[18px]" />Stranice
                  </Button>
                  <Button className={small} onClick={() => void finish(book, today)}>
                    <Icon name="check" className="size-[18px] text-accent" />Završeno
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-3.5 text-[15px] text-muted">Ocjena</p>
                <RatingInput rating={book.rating} onChange={(rating) => void saved(setRating(book.id, rating))} />
                <dl className="mt-2 grid gap-3">
                  <div>
                    <dt className="text-[15px] text-muted">Završeno</dt>
                    <dd className="mt-0.5 font-[550]">{book.finishedDate ? formatFull(book.finishedDate) : 'bez datuma'}</dd>
                  </div>
                  {book.totalPages && (
                    <div>
                      <dt className="text-[15px] text-muted">Broj stranica</dt>
                      <dd className="mt-0.5 font-[550]">{formatNumber(book.totalPages)}</dd>
                    </div>
                  )}
                </dl>
              </>
            )}
          </div>
        </GlassCard>

        <div className={`book-panels ${pages.length ? 'has-pages' : ''}`}>
          <div className="grid gap-3.5">
            <section aria-labelledby="dojam" className="glass-still px-[18px] pt-3 pb-4">
              <h2 id="dojam" className="flex min-h-11 items-center text-[19px]">Dojam</h2>
              <Impression key={book.id} id={book.id} stored={book.impression ?? ''} />
            </section>
            <section aria-labelledby="citati" className="glass-still px-[18px] pt-3 pb-4">
              <div className="flex min-h-11 items-center justify-between gap-2">
                <h2 id="citati" className="text-[19px]">Omiljeni citati</h2>
                <Button variant="plain" aria-label="Dodaj citat" className="grid-flow-col gap-[5px] px-1.5 text-[15px] active:bg-active" onClick={() => setQuote('new')}>
                  <Icon name="plus" className="size-[18px] text-accent" />Citat
                </Button>
              </div>
              {book.quotes.length ? (
                <ul className="divide-y divide-hair">
                  {book.quotes.map((text, i) => <li key={i}><button type="button" className="quote" onClick={() => setQuote(i)}>{text}</button></li>)}
                </ul>
              ) : <p className="text-muted">Rečenice koje želiš zapamtiti.</p>}
            </section>
          </div>
          {!!pages.length && (
            <section aria-labelledby="stranice" className="glass-still px-[18px] pt-3 pb-4">
              <div className="flex min-h-11 items-center justify-between gap-2">
                <h2 id="stranice" className="text-[19px]">Pročitane stranice</h2>
                <p className="text-[15px] text-muted">{formatNumber(read)}</p>
              </div>
              <ul className="divide-y divide-hair">
                {newest.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      aria-label={`Ispravi unos: ${relativeDay(e.date, today)}, ${e.pages} str.`}
                      onClick={() => setEntry(e)}
                      className="flex min-h-12 w-full items-center gap-2.5 text-left active:bg-active"
                    >
                      <span className="flex-1">{relativeDay(e.date, today)}</span>
                      <b className="font-semibold">{formatNumber(e.pages)}</b>
                      <Icon name="pen" className="size-[17px] text-accent" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <BookDialog target={dialog === 'edit' ? book : undefined} image={image} read={read} today={today} onClose={() => setDialog(undefined)} />
      <PagesDialog book={dialog === 'pages' ? book : undefined} pages={pages} today={today} onClose={() => setDialog(undefined)} />
      <EntryDialog book={book} entry={entry} read={read} today={today} onClose={() => setEntry(undefined)} />
      <QuoteDialog book={book} quote={quote} onClose={() => setQuote(undefined)} />
    </>
  )
}

/** Svaka se izmjena sprema odmah, pa ni nagli odlazak s ekrana ne gubi tekst. */
function Impression({ id, stored }: { id: string; stored: string }) {
  const [local, setLocal] = useState<string>()
  const text = local ?? stored
  useEffect(() => {
    if (local === stored) setLocal((current) => (current === local ? undefined : current))
  }, [local, stored])

  // Polje raste s tekstom.
  const area = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const e = area.current!
    e.style.height = '0'
    e.style.height = `${Math.max(112, e.scrollHeight)}px`
  }, [text])

  return (
    <textarea
      ref={area}
      aria-labelledby="dojam"
      placeholder="Kakva je knjiga?"
      value={text}
      onChange={(e) => {
        setLocal(e.target.value)
        void saved(setImpression(id, e.target.value))
      }}
      onBlur={() => { if (!local?.trim()) setLocal(undefined) }}
      className="block w-full resize-none rounded-[4px] bg-transparent leading-[1.5] placeholder:text-muted placeholder:opacity-100"
    />
  )
}
