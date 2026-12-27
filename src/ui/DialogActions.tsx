import { useState } from 'react'
import { Button } from './Button'

interface Props {
  submit: string
  onCancel: () => void
  /** Prvi dodir traži potvrdu, tek drugi briše. */
  onDelete?: () => void
}

export function DialogActions({ submit, onCancel, onDelete }: Props) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="mt-1 flex justify-end gap-2">
      {onDelete && (
        <Button
          variant="plain"
          className={`mr-auto ${confirming ? 'px-3 shadow-hairline' : 'pr-3'}`}
          onClick={() => (confirming ? onDelete() : setConfirming(true))}
        >
          {confirming ? 'Potvrdi brisanje' : 'Obriši'}
        </Button>
      )}
      <Button variant="plain" className="px-3" onClick={onCancel}>Odustani</Button>
      <Button variant="primary" type="submit" className="px-[18px]">{submit}</Button>
    </div>
  )
}
