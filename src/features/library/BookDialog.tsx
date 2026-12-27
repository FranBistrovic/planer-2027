import { useEffect, useRef, useState } from 'react'
import { saveBook, type CoverImage } from '../../data/books'
import type { Book, Shade } from '../../data/types'
import { MAX_PAGES, isComplete, pagesCount } from '../../domain/books'
import type { DateStr } from '../../domain/dates'
import { Button } from '../../ui/Button'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { Icon } from '../../ui/icons'
import { openPicker } from '../../ui/openPicker'
import { shrinkImage } from '../../ui/shrinkImage'
import { saved, showToast } from '../../ui/toast'
import { BookCover, imageUrl } from './BookCover'

const SHADES: Shade[] = [1, 2, 3, 4, 5, 6]
const STATUS = [{ value: 'reading', content: 'Čitam' }, { value: 'read', content: 'Već pročitano' }] satisfies { value: Book['status']; content: string }[]

/** Postojeća knjiga ili početni izbor za novu. */
export type BookTarget = Book | Pick<Book, 'status' | 'coverShade'>

interface Props {
  target: BookTarget | undefined
  /** Spremljena slika korica. */
  image?: string
  /** Koliko je stranica te knjige uneseno. */
  read?: number
  today: DateStr
  onClose: () => void
}

export function BookDialog({ target, ...props }: Props) {
  return (
    <Dialog open={!!target} title={target && 'id' in target ? 'Uredi knjigu' : 'Nova knjiga'} onClose={props.onClose}>
      {target && <BookForm target={target} {...props} />}
    </Dialog>
  )
}

function BookForm({ target, image, read = 0, today, onClose }: Props & { target: BookTarget }) {
  const book = 'id' in target ? target : undefined
  const [status, setStatus] = useState(target.status)
  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [total, setTotal] = useState(String(book?.totalPages ?? ''))
  const [finished, setFinished] = useState(book?.finishedDate ?? '')
  const [shade, setShade] = useState(target.coverShade)
  /** `undefined` dok se slika ne promijeni, `null` kad se ukloni. */
  const [cover, setCover] = useState<CoverImage | null>()
  const [preview, setPreview] = useState(image)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!cover) return setPreview(cover === null ? undefined : image)
    const url = imageUrl(cover)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [cover, image])

  async function choose(file: File) {
    setBusy(true)
    setError('')
    try {
      setCover(await shrinkImage(file, 600, 900))
    } catch (e) {
      console.warn(e)
      setError('Ta se slika ne može otvoriti. Odaberi drugu.')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const totalPages = Number(total) || undefined
    if (totalPages && totalPages < read) return setError(`Već je pročitano ${pagesCount(read)}, pa ukupan broj ne može biti manji.`)
    setBusy(true)
    const work = saveBook(book?.id, {
      title: title.trim(),
      author: author.trim() || undefined,
      status,
      totalPages,
      finishedDate: (status === 'read' && finished) || undefined,
      coverShade: shade,
    }, today, cover)
    if (!(await saved(work))) return setBusy(false)
    const { status: now } = await work
    if (now !== book?.status) showToast(now === 'read' ? 'Knjiga je na polici' : 'Knjiga je u „Čitam“')
    onClose()
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
      {/* Kad su unesene sve stranice, o mjestu odlučuju one. */}
      {!(book && isComplete(book, read)) && <Choices legend="Stanje" name="stanje" choices={STATUS} value={status} onChange={setStatus} />}
      <Field label="Naslov">
        {(id) => <input id={id} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />}
      </Field>
      <Field label="Autor (neobavezno)">
        {(id) => <input id={id} className={inputClass} value={author} onChange={(e) => setAuthor(e.target.value)} autoComplete="off" />}
      </Field>
      <div className="grid grid-cols-2 items-end gap-2.5">
        <Field label="Broj stranica (neobavezno)">
          {(id) => (
            <input
              id={id}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_PAGES}
              step={1}
              autoComplete="off"
              className={inputClass}
              value={total}
              onChange={(e) => { setTotal(e.target.value); setError('') }}
            />
          )}
        </Field>
        {status === 'read' && (
          <Field label="Završeno (neobavezno)">
            {(id) => <input id={id} type="date" max={today} className={inputClass} value={finished} onClick={openPicker} onChange={(e) => setFinished(e.target.value)} />}
          </Field>
        )}
      </div>
      <div className="grid grid-cols-[92px_minmax(0,1fr)] items-start gap-4">
        <BookCover title={title.trim() || 'Naslov'} author={author.trim()} shade={shade} image={preview} />
        <div className="grid justify-items-start gap-2.5">
          {!preview && (
            <div className="max-w-[190px]">
              <Choices
                legend="Nijansa korica"
                name="nijansa"
                swatch
                value={shade}
                onChange={setShade}
                choices={SHADES.map((n) => ({
                  value: n,
                  label: `Nijansa ${n} od 6`,
                  content: <Icon name="check" />,
                  style: { background: `var(--n${n})`, color: `var(--g${n})` },
                }))}
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button className="grid-flow-col gap-[7px] px-3.5 text-[15px]" onClick={() => picker.current!.click()}>
              <Icon name="photo" className="size-[18px] text-accent" />{preview ? 'Druga slika' : 'Odaberi sliku'}
            </Button>
            {preview && <Button className="px-3.5 text-[15px]" onClick={() => setCover(null)}>Ukloni sliku</Button>}
          </div>
          <input
            ref={picker}
            type="file"
            accept="image/*"
            aria-label="Slika korica"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Ista slika mora se moći odabrati i drugi put.
              e.target.value = ''
              if (file) void choose(file)
            }}
          />
        </div>
      </div>
      {error && <p role="alert" className="font-medium">{error}</p>}
      <DialogActions submit="Spremi" onCancel={onClose} />
    </form>
  )
}
