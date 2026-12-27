import { useState } from 'react'
import { addQuote, deleteQuote, updateQuote } from '../../data/books'
import type { Book } from '../../data/types'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass } from '../../ui/Field'
import { saved, showToast } from '../../ui/toast'

interface Props {
  book: Book
  /** Redni broj citata, ili `new`. */
  quote: number | 'new' | undefined
  onClose: () => void
}

export function QuoteDialog({ quote, ...props }: Props) {
  return (
    <Dialog open={quote !== undefined} title={quote === 'new' ? 'Novi citat' : 'Citat'} onClose={props.onClose}>
      {quote !== undefined && <QuoteForm quote={quote} {...props} />}
    </Dialog>
  )
}

function QuoteForm({ book, quote, onClose }: Props & { quote: number | 'new' }) {
  const [text, setText] = useState(quote === 'new' ? '' : book.quotes[quote] ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    const value = text.trim()
    if (saving || !value) return
    setSaving(true)
    if (await saved(quote === 'new' ? addQuote(book.id, value) : updateQuote(book.id, quote, value))) onClose()
    else setSaving(false)
  }

  async function remove(index: number) {
    if (saving) return
    setSaving(true)
    const work = deleteQuote(book.id, index)
    if (!(await saved(work))) return setSaving(false)
    const undo = await work
    onClose()
    showToast('Citat je obrisan', () => { void saved(undo()) })
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <Field label="Tekst">
        {(id) => (
          <textarea id={id} data-autofocus rows={5} required className={`${inputClass} resize-none`} value={text} onChange={(e) => setText(e.target.value)} />
        )}
      </Field>
      <DialogActions submit="Spremi" onCancel={onClose} undoable onDelete={quote === 'new' ? undefined : () => void remove(quote)} />
    </form>
  )
}
