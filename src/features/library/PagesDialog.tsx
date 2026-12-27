import { useState } from 'react'
import { deletePages } from '../../data/books'
import type { Book, BookPages } from '../../data/types'
import { MAX_PAGES, pagesCount, pagesLeft, sumPages } from '../../domain/books'
import type { DateStr } from '../../domain/dates'
import { formatNumber } from '../../domain/numbers'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, inputClass } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { saved } from '../../ui/toast'
import { addReadPages, finish } from './actions'
import { relativeDay } from './relativeDay'
import { Progress } from './Progress'

const QUICK = [10, 20, 30, 50]

interface Props {
  book: Book | undefined
  /** Unosi te knjige. */
  pages: BookPages[]
  today: DateStr
  onClose: () => void
  /** Otvara stranicu knjige; nema ga kad je već otvorena. */
  onDetails?: () => void
}

export function PagesDialog({ book, ...props }: Props) {
  return (
    <Dialog open={!!book} title={book?.title ?? ''} onClose={props.onClose}>
      {book && <PagesForm book={book} {...props} />}
    </Dialog>
  )
}

function PagesForm({ book, pages, today, onClose, onDetails }: Props & { book: Book }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const read = sumPages(pages)
  const left = pagesLeft(book, read)
  const last = pages.reduce<BookPages | undefined>((a, b) => (a && a.createdAt > b.createdAt ? a : b), undefined)

  // Dvostruki dodir ne smije dodati stranice dvaput.
  async function run(work: () => Promise<boolean>, close = true) {
    if (saving) return
    setSaving(true)
    if ((await work()) && close) onClose()
    else setSaving(false)
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const count = Number(value)
        if (count > left) setError(`Do kraja je ostalo još ${pagesCount(left)}.`)
        else void run(() => addReadPages(book, count, today))
      }}
    >
      <div role="status"><Progress book={book} read={read} /></div>
      <fieldset>
        <legend className="mb-1.5 text-[15px] text-muted">Dodaj pročitane stranice</legend>
        <div className="grid grid-cols-4 gap-2">
          {QUICK.map((n) => (
            <Button
              key={n}
              aria-label={`Dodaj ${pagesCount(n)}`}
              disabled={n > left}
              className="min-h-[52px] text-[18px] disabled:text-muted disabled:opacity-55"
              onClick={() => void run(() => addReadPages(book, n, today))}
            >
              +{n}
            </Button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Drugi broj">
            {(id) => (
              <input
                id={id}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_PAGES}
                step={1}
                required
                autoComplete="off"
                className={inputClass}
                value={value}
                onChange={(e) => { setValue(e.target.value); setError('') }}
              />
            )}
          </Field>
        </div>
        <Button variant="primary" type="submit" className="min-h-[46px] px-5">Dodaj</Button>
      </div>
      {error && <p role="alert" className="font-medium">{error}</p>}
      {last && (
        <div className="flex items-center justify-between gap-2 border-t border-hair pt-2">
          <p>Zadnji unos: {relativeDay(last.date, today).toLowerCase()}, {formatNumber(last.pages)} str.</p>
          <Button
            variant="plain"
            aria-label="Poništi zadnji unos"
            className="grid-flow-col gap-1.5 px-1.5 text-[15px] active:bg-active"
            onClick={() => void run(() => saved(deletePages(last, today)), false)}
          >
            <Icon name="undo" className="size-[18px] text-accent" />Poništi
          </Button>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="plain" className="mr-auto pr-3" onClick={() => void run(() => finish(book, today))}>Završeno</Button>
        {onDetails && <Button variant="plain" className="px-3" onClick={onDetails}>Detalji</Button>}
        <Button variant="plain" className="pl-3" onClick={onClose}>Zatvori</Button>
      </div>
    </form>
  )
}
