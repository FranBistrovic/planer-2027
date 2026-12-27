import { useState } from 'react'
import { deleteTask, type TaskFields } from '../../data/tasks'
import type { Category, Task } from '../../data/types'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { saved } from '../../ui/toast'

interface Props {
  task: Task | undefined
  categories: Category[]
  onClose: () => void
  /** Vraća je li spremljeno; dijalog se zatvara tek tada. */
  onSave: (changes: TaskFields) => Promise<boolean>
}

export function TaskDialog({ task, ...props }: Props) {
  return (
    <Dialog open={!!task} title="Obaveza" onClose={props.onClose}>
      {task && <TaskForm task={task} {...props} />}
    </Dialog>
  )
}

function TaskForm({ task, categories, onClose, onSave }: Props & { task: Task }) {
  const [title, setTitle] = useState(task.title)
  const [categoryId, setCategoryId] = useState(task.categoryId)
  const [date, setDate] = useState(task.date ?? '')
  const [note, setNote] = useState(task.note ?? '')

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        const changes = { title: title.trim(), categoryId, date: date || undefined, note: note.trim() || undefined }
        if (await onSave(changes)) onClose()
      }}
    >
      <Field label="Naslov">
        {(id) => (
          <input id={id} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required pattern={NOT_BLANK} autoComplete="off" />
        )}
      </Field>
      <Field label="Kategorija">
        {(id) => (
          <select id={id} className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      </Field>
      <Field label="Datum (neobavezno)">
        {(id) => (
          <div className="flex gap-2">
            <input id={id} type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
            {date && <Button className="flex-none px-3.5" onClick={() => setDate('')}>Bez datuma</Button>}
          </div>
        )}
      </Field>
      <Field label="Bilješka">
        {(id) => <textarea id={id} rows={2} className={`${inputClass} resize-none`} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <DialogActions
        submit="Spremi"
        onCancel={onClose}
        onDelete={async () => { if (await saved(deleteTask(task.id))) onClose() }}
      />
    </form>
  )
}
