import { useState } from 'react'
import type { TaskFields } from '../../data/tasks'
import type { Category } from '../../data/types'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { OptionalField } from '../../ui/OptionalField'
import { CategoryDialog } from './CategoryDialog'

type NewTask = Pick<TaskFields, 'title' | 'categoryId' | 'time'>

interface Props {
  open: boolean
  categories: Category[]
  onClose: () => void
  /** Vraća je li spremljeno; dijalog se zatvara tek tada. */
  onSave: (task: NewTask) => Promise<boolean>
}

/** Kratak unos obaveze za prikazani dan. Kategorija se po potrebi stvara usput. */
export function NewTaskDialog({ open, categories, onClose, onSave }: Props) {
  const [categoryId, setCategoryId] = useState<string>()
  const [creating, setCreating] = useState(false)
  const close = () => { setCategoryId(undefined); onClose() }
  return (
    <>
      <Dialog open={open} title="Nova obaveza" onClose={close}>
        <NewTaskForm
          categories={categories}
          categoryId={categoryId ?? categories[0].id}
          onCategory={setCategoryId}
          onNewCategory={() => setCreating(true)}
          onClose={close}
          onSave={onSave}
        />
      </Dialog>
      <CategoryDialog open={creating} onClose={() => setCreating(false)} onCreated={setCategoryId} />
    </>
  )
}

const NEW = 'nova'

interface FormProps extends Omit<Props, 'open'> {
  categoryId: string
  onCategory: (id: string) => void
  onNewCategory: () => void
}

function NewTaskForm({ categories, categoryId, onCategory, onNewCategory, onClose, onSave }: FormProps) {
  const [title, setTitle] = useState('')
  const [time, setTime] = useState('')
  const [saving, setSaving] = useState(false)
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        setSaving(true)
        if (await onSave({ title: title.trim(), categoryId, time: time || undefined })) onClose()
        else setSaving(false)
      }}
    >
      <Field label="Naslov">
        {(id) => (
          <input id={id} data-autofocus className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-2.5 *:min-w-0">
        <Field label="Kategorija">
          {(id) => (
            <select
              id={id}
              className={inputClass}
              value={categoryId}
              // Odustajanjem od nove kategorije ostaje dosadašnji izbor.
              onChange={(e) => (e.target.value === NEW ? onNewCategory() : onCategory(e.target.value))}
            >
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value={NEW}>Nova kategorija…</option>
            </select>
          )}
        </Field>
        <OptionalField label="Vrijeme (neobavezno)" clearLabel="Ukloni vrijeme" type="time" value={time} onChange={setTime} />
      </div>
      <DialogActions submit="Spremi" onCancel={onClose} />
    </form>
  )
}
