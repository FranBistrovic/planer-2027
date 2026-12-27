import { useState } from 'react'
import { addCategory } from '../../data/categories'
import type { Shade } from '../../data/types'
import { Choices } from '../../ui/Choices'
import { Dialog } from '../../ui/Dialog'
import { DialogActions } from '../../ui/DialogActions'
import { Field, inputClass, NOT_BLANK } from '../../ui/Field'
import { CATEGORY_ICONS, Icon, type IconName } from '../../ui/icons'
import { saved } from '../../ui/toast'

interface Props {
  open: boolean
  onClose: () => void
  onCreated: (id: string) => void
}

const SHADES: Shade[] = [1, 2, 3, 4, 5, 6]

export function CategoryDialog(props: Props) {
  return (
    <Dialog open={props.open} title="Nova kategorija" onClose={props.onClose}>
      <CategoryForm {...props} />
    </Dialog>
  )
}

function CategoryForm({ onClose, onCreated }: Props) {
  const [name, setName] = useState('')
  const [shade, setShade] = useState<Shade>(3)
  const [icon, setIcon] = useState<IconName>('star')
  const [saving, setSaving] = useState(false)

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        setSaving(true)
        const creation = addCategory({ name: name.trim(), shade, icon })
        if (await saved(creation)) {
          onClose()
          onCreated(await creation)
        } else setSaving(false)
      }}
    >
      <Field label="Naziv">
        {(id) => (
          <input id={id} data-autofocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required pattern={NOT_BLANK} maxLength={24} autoComplete="off" />
        )}
      </Field>
      <Choices
        legend="Nijansa"
        name="shade"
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
      <Choices
        legend="Ikona"
        name="icon"
        value={icon}
        onChange={setIcon}
        choices={CATEGORY_ICONS.map(([key, label]) => ({ value: key, label, content: <Icon name={key} /> }))}
      />
      <DialogActions submit="Stvori" onCancel={onClose} />
    </form>
  )
}
