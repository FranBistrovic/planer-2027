import { useState } from 'react'
import { addCategory, updateCategory } from '../../data/categories'
import type { Category, Shade } from '../../data/types'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { CATEGORY_ICONS, categoryIconName, Icon, type IconName } from '../../ui/icons'
import { ShadeChoices } from '../../ui/ShadeChoices'
import { saved } from '../../ui/toast'

interface Props {
  open: boolean
  onClose: () => void
  onCreated: (id: string) => void
}

export function CategoryDialog(props: Props) {
  return (
    <Dialog open={props.open} title="Nova kategorija" onClose={props.onClose}>
      <CategoryForm {...props} />
    </Dialog>
  )
}

interface FormProps {
  /** Bez nje nastaje nova. */
  category?: Category
  onClose: () => void
  onCreated?: (id: string) => void
  onDelete?: () => Promise<void>
}

export function CategoryForm({ category, onClose, onCreated, onDelete }: FormProps) {
  const [name, setName] = useState(category?.name ?? '')
  const [shade, setShade] = useState<Shade>(category?.shade ?? 3)
  const [icon, setIcon] = useState<IconName>(categoryIconName(category?.icon ?? 'star'))
  const [saving, setSaving] = useState(false)

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        setSaving(true)
        const fields = { name: name.trim(), shade, icon }
        const work = category ? updateCategory(category.id, fields).then(() => category.id) : addCategory(fields)
        if (await saved(work)) {
          onClose()
          onCreated?.(await work)
        } else setSaving(false)
      }}
    >
      <Field label="Naziv">
        {(id) => (
          <input id={id} data-autofocus={category ? undefined : true} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required pattern={NOT_BLANK} maxLength={24} autoComplete="off" />
        )}
      </Field>
      <ShadeChoices legend="Nijansa" value={shade} onChange={setShade} />
      <Choices
        legend="Ikona"
        name="icon"
        value={icon}
        onChange={setIcon}
        choices={CATEGORY_ICONS.map(([key, label]) => ({ value: key, label, content: <Icon name={key} /> }))}
      />
      {category?.isTraining && <p className="text-[14px] text-muted">O ovoj kategoriji ovisi gumb „Odrađeno”, pa se ne može obrisati.</p>}
      {category?.isStudy && <p className="text-[14px] text-muted">O ovoj kategoriji ovisi ekran Faks, pa se ne može obrisati.</p>}
      <DialogActions submit={category ? 'Spremi' : 'Stvori'} onCancel={onClose} undoable onDelete={onDelete && (() => void onDelete())} />
    </form>
  )
}
