import { useLayoutEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useCovers, useLibrary } from '../../data/books'
import type { Book, BookPages } from '../../data/types'
import { booksCount, finishedInYear, matchesBook, shelfByYear, sortByRating, sumPages } from '../../domain/books'
import { formatFull, formatShort, type DateStr } from '../../domain/dates'
import { Button } from '../../ui/Button'
import { GlassCard } from '../../ui/GlassCard'
import { Icon } from '../../ui/icons'
import { storedUrl } from '../../ui/imageUrl'
import { ScreenHeader } from '../../ui/ScreenHeader'
import { nextShade } from '../../ui/ShadeChoices'
import { useToday } from '../../ui/useToday'
import { BookCover } from './BookCover'
import { BookDialog, type BookTarget } from './BookDialog'
import { BookScreen } from './BookScreen'
import { PagesDialog } from './PagesDialog'
import { Progress } from './Progress'
import { Stars } from './Stars'

export function LibraryScreen() {
  const { id } = useParams()
  const today = useToday()
  const library = useLibrary()
  const covers = useCovers()
  // Slike se čekaju, da se umjesto njih nakratko ne pojave nacrtane korice.
  if (!library || !covers) return <ScreenHeader title="Knjižnica" />

  const image = (bookId: string) => storedUrl(`korice-${bookId}`, covers.get(bookId))
  if (id === undefined) return <Library {...library} image={image} today={today} />
  const book = library.books.find((b) => b.id === id)
  if (!book) return <Navigate to="/knjiznica" replace />
  return <BookScreen key={id} book={book} pages={library.pages.filter((p) => p.bookId === id)} image={image(id)} today={today} />
}

/** Pretraga, redoslijed i mjesto na popisu ostaju pri povratku s knjige. */
const kept = { query: '', byRating: false, scroll: 0 }

interface Props {
  books: Book[]
  pages: BookPages[]
  image: (bookId: string) => string | undefined
  today: DateStr
}

function Library({ books, pages, image, today }: Props) {
  const navigate = useNavigate()
  const [query, setQuery] = useState(kept.query)
  const [byRating, setByRating] = useState(kept.byRating)
  const [adding, setAdding] = useState<BookTarget>()
  const [openId, setOpenId] = useState<string>()
  useLayoutEffect(() => {
    scrollTo(0, kept.scroll)
    kept.scroll = 0
  }, [])
  const leave = () => { kept.scroll = scrollY }

  const add = (status: Book['status']) => setAdding({ status, coverShade: nextShade(books.length) })
  const entries = (bookId: string) => pages.filter((p) => p.bookId === bookId)
  const cover = (book: Book) => <BookCover title={book.title} author={book.author} shade={book.coverShade} image={image(book.id)} />
  const dialogs = (
    <>
      <BookDialog target={adding} today={today} onClose={() => setAdding(undefined)} />
      <PagesDialog
        book={books.find((b) => b.id === openId && b.status === 'reading')}
        pages={openId ? entries(openId) : []}
        today={today}
        onClose={() => setOpenId(undefined)}
        onDetails={() => { leave(); navigate(`/knjiznica/${openId}`) }}
      />
    </>
  )

  if (!books.length) {
    return (
      <>
        <ScreenHeader title="Knjižnica" />
        <GlassCard className="grid flex-1 content-center justify-items-center gap-3 px-6 py-10 text-center">
          <div className="empty-shelf">
            {([[2, 'Šuma'], [3, 'Proces'], [5, 'Mali princ']] as const).map(([shade, title]) => <BookCover key={title} blank title={title} shade={shade} />)}
          </div>
          <h2 className="text-[23px]">Polica čeka prvu knjigu</h2>
          <p className="max-w-[430px] text-muted">Dodaj knjigu koju upravo čitaš ili neku već pročitanu. Dovoljan je naslov.</p>
          <div className="mt-1.5 flex gap-2">
            <Button className="px-3.5 text-[15px]" onClick={() => add('read')}>Već pročitano</Button>
            <Button variant="primary" className={plus} onClick={() => add('reading')}><Icon name="plus" className="size-[18px]" />Čitam</Button>
          </div>
        </GlassCard>
        {dialogs}
      </>
    )
  }

  const searching = !!query.trim()
  const found = books.filter((b) => matchesBook(b, query))
  const reading = found.filter((b) => b.status === 'reading').sort((a, b) => a.createdAt - b.createdAt)
  const shelf = found.filter((b) => b.status === 'read')
  const year = today.slice(0, 4)
  const row = (books: Book[], caption: (book: Book) => ReactNode, className = '') => (
    <ul className={`shelf ${className}`}>
      {books.map((book) => (
        <li key={book.id}>
          <Link to={`/knjiznica/${book.id}`} onClick={leave} aria-label={describe(book)} className="block rounded-button px-2.5 pt-1 focus-visible:-outline-offset-2">
            {cover(book)}
            <span className="shelf-caption">
              {book.rating ? <Stars rating={book.rating} /> : <span>bez ocjene</span>}
              {caption(book)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <header className="flex min-h-[52px] items-center justify-between gap-3 px-1.5 py-1">
        <div>
          <h1 className="text-[31px] tracking-[-.022em]">Knjižnica</h1>
          <p className="mt-0.5 text-[15px] text-muted">Pročitano u {year}.: {booksCount(finishedInYear(books, year))}</p>
        </div>
        <Button variant="primary" aria-label="Dodaj knjigu" className={plus} onClick={() => add('reading')}>
          <Icon name="plus" className="size-[18px]" />Knjiga
        </Button>
      </header>

      <div role="search" className="flex items-center rounded-nav bg-fill pl-[13px] shadow-hairline focus-within:shadow-focus">
        <Icon name="search" className="size-[22px] text-muted" />
        <input
          type="search"
          aria-label="Pretraži knjige"
          placeholder="Naslov ili autor"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(kept.query = e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className="h-[46px] min-w-0 flex-1 appearance-none bg-transparent px-2.5 text-[16px] outline-none placeholder:text-muted placeholder:opacity-100 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" aria-label="Očisti pretragu" className="grid size-11 place-items-center rounded-button" onClick={() => setQuery(kept.query = '')}>
            <Icon name="close" />
          </button>
        )}
      </div>

      {searching && !found.length && <GlassCard className="p-5"><p role="status" className="text-muted">Nema knjige za „{query.trim()}“.</p></GlassCard>}

      {(!searching || !!reading.length) && (
        <GlassCard aria-labelledby="citam" className="p-4">
          <h2 id="citam" className="mb-3 px-1 text-[23px]">Čitam</h2>
          {reading.length ? (
            <div className="reading-list">
              {reading.map((book) => (
                <article key={book.id} aria-label={book.title} className="flex flex-col rounded-group bg-fill shadow-hairline">
                  <button
                    type="button"
                    aria-label={`Dodaj stranice: ${describe(book)}`}
                    onClick={() => setOpenId(book.id)}
                    className="grid flex-1 grid-cols-[88px_minmax(0,1fr)] gap-3.5 rounded-group px-3 pt-3 pb-2 text-left active:bg-active"
                  >
                    {cover(book)}
                    <span className="flex min-w-0 flex-col">
                      <span className="line-clamp-3 text-[17.5px] leading-[1.22] font-semibold wrap-anywhere">{book.title}</span>
                      {book.author && <span className="mt-0.5 line-clamp-2 text-[15px] text-muted">{book.author}</span>}
                      <Progress book={book} read={sumPages(entries(book.id))} className="mt-auto pt-2" />
                    </span>
                  </button>
                  <div className="grid grid-cols-2 gap-2 px-3 pb-3">
                    <Button aria-label={`Stranice: ${book.title}`} className="grid-flow-col justify-center gap-[7px] text-[15px]" onClick={() => setOpenId(book.id)}>
                      <Icon name="plus" className="size-[18px] text-accent" />Stranice
                    </Button>
                    <Link
                      to={`/knjiznica/${book.id}`}
                      onClick={leave}
                      aria-label={`Detalji: ${book.title}`}
                      className="grid min-h-11 place-items-center rounded-button bg-fill text-[15px] font-[550] shadow-hairline active:bg-active"
                    >
                      Detalji
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="px-1 pb-1 text-muted">Trenutačno nema započete knjige.</p>}
        </GlassCard>
      )}

      {(!searching || !!shelf.length) && (
        <GlassCard aria-labelledby="polica" className="p-4">
          <div className="mb-3 flex items-center justify-between gap-3 px-1">
            <h2 id="polica" className="text-[23px]">Polica</h2>
            {!!shelf.length && (
              <div role="group" aria-label="Redoslijed police" className="flex gap-1 rounded-group bg-active p-1">
                {([[false, 'Po datumu'], [true, 'Po ocjeni']] as const).map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={byRating === value}
                    onClick={() => setByRating(kept.byRating = value)}
                    className="min-h-11 rounded-button px-[15px] text-[15px] font-[550] whitespace-nowrap aria-pressed:bg-accent aria-pressed:text-on-accent"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!shelf.length ? <p className="px-1 pb-1 text-muted">Ovdje će stajati pročitane knjige.</p>
            : byRating ? row(sortByRating(shelf), ({ finishedDate }) => <span>{finishedDate ? formatShort(finishedDate, '') : 'bez datuma'}</span>)
              : shelfByYear(shelf).map(({ year, books }) => (
                <section key={year ?? ''} aria-label={year ? `${year}.` : 'Bez datuma'} className="not-first-of-type:mt-5">
                  <div className="flex items-baseline gap-2.5 px-1 pb-2.5">
                    <h3 className="text-[18px]">{year ? `${year}.` : 'Bez datuma'}</h3>
                    {/* Za vrijeme pretrage broj pronađenih izgledao bi kao godišnji zbroj. */}
                    {!searching && <p className="text-[15px] text-muted">{booksCount(books.length)}</p>}
                  </div>
                  {row(books, ({ finishedDate }) => finishedDate && <span>{formatShort(finishedDate, finishedDate)}</span>, year ? '' : 'is-undated')}
                </section>
              ))}
        </GlassCard>
      )}
      {dialogs}
    </>
  )
}

const plus = 'grid-flow-col gap-[7px] px-3.5 text-[15px]'

const describe = ({ title, author, rating, finishedDate }: Book) =>
  [title, author, rating && `ocjena ${rating} od 5`, finishedDate && `završeno ${formatFull(finishedDate)}`].filter(Boolean).join(', ')
