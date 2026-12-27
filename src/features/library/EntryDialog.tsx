import { useState } from 'react'
import { deletePages, updatePages } from '../../data/books'
import type { Book, BookPages } from '../../data/types'
import { MAX_PAGES, pagesCount, pagesLeft } from '../../domain/books'
import type { DateStr } from '../../domain/dates'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { openPicker } from '../../ui/openPicker'
import { changedPages } from './actions'

interface Props {
  book: Book
  /** Unos koji se ispravlja. */
  entry: BookPages | undefined
  /** Zbroj svih unosa knjige. */
  read: number
  today: DateStr
  onClose: () => void
}

export function EntryDialog({ entry, ...props }: Props) {
  return (
    <Dialog open={!!entry} title="Pročitane stranice" onClose={props.onClose}>
      {entry && <EntryForm entry={entry} {...props} />}
    </Dialog>
  )
}

function EntryForm({ book, entry, read, today, onClose }: Props & { entry: BookPages }) {
  const [pages, setPages] = useState(String(entry.pages))
  const [date, setDate] = useState(entry.date)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const most = pagesLeft(book, read - entry.pages)

  async function run(work: () => Promise<boolean>) {
    if (saving) return
    setSaving(true)
    if (await work()) onClose()
    else setSaving(false)
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const count = Number(pages)
        if (count > most) setError(`Uz ostale unose stane najviše ${pagesCount(most)}.`)
        else void run(() => changedPages(book, updatePages(entry, { pages: count, date }, today), 'Unos je ispravljen'))
      }}
    >
      <Field label="Broj stranica">
        {(id) => (
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_PAGES}
            step={1}
            required
            className={inputClass}
            value={pages}
            onChange={(e) => { setPages(e.target.value); setError('') }}
          />
        )}
      </Field>
      <Field label="Datum">
        {(id) => (
          <input id={id} type="date" required max={today} className={inputClass} value={date} onClick={openPicker} onChange={(e) => setDate(e.target.value)} />
        )}
      </Field>
      {error && <p role="alert" className="font-medium">{error}</p>}
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        undoable
        onDelete={() => void run(() => changedPages(book, deletePages(entry, today), 'Unos je obrisan'))}
      />
    </form>
  )
}
