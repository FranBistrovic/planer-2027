import { useEffect, useId, useRef, type ReactNode } from 'react'

interface Props {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** Izvorni <dialog>: fokus ostaje unutra, a Escape zatvara. */
export function Dialog({ open, title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-28px)] w-[min(440px,calc(100vw-28px))] rounded-dialog bg-solid p-[22px] text-ink shadow-dialog"
    >
      <h2 id={titleId} className="mb-4 text-[21px]">{title}</h2>
      {open && children}
    </dialog>
  )
}
