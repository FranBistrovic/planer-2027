import { useState } from 'react'
import { Button } from './Button'
import { Icon } from './icons'

interface Props {
  submit: string
  onCancel: () => void
  onDelete?: () => void
  deleteLabel?: string
  /** Briše na prvi dodir, za ono što se nakon brisanja može vratiti. Inače drugi dodir potvrđuje. */
  undoable?: boolean
}

export function DialogActions({ submit, onCancel, onDelete, deleteLabel = 'Obriši', undoable }: Props) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="dialog-actions mt-1 flex flex-wrap justify-end gap-2">
      {onDelete && (
        <Button
          className="mr-auto grid-flow-col gap-[7px] pr-3.5 pl-[11px]"
          onClick={() => (undoable || confirming ? onDelete() : setConfirming(true))}
        >
          <Icon name="trash" className="size-[18px] text-accent" />
          {confirming ? 'Potvrdi brisanje' : deleteLabel}
        </Button>
      )}
      <Button variant="plain" className="px-3" onClick={onCancel}>Odustani</Button>
      <Button variant="primary" type="submit" className="px-[18px]">{submit}</Button>
    </div>
  )
}
