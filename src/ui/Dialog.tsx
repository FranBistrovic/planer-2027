import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './icons'

interface Props {
  open: boolean
  title: string
  /** Mali prozor i na iPhoneu, gdje su obrasci inače preko cijelog zaslona. */
  small?: boolean
  /** Dijalog koji ništa ne uređuje, pa promjene s drugog uređaja ne moraju čekati da se zatvori. */
  idle?: boolean
  onClose: () => void
  children: ReactNode
}

/** Izvorni <dialog>: fokus ostaje unutra, a Escape zatvara. */
export function Dialog({ open, title, small, idle, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // Bez [data-autofocus] fokus ide na naslov, da se na iPadu ne otvori tipkovnica.
      const target = dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog.querySelector('h2')
      target?.focus({ preventScroll: true })
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  // Novi korak istog dijaloga ima drugi naslov, a dodirnuti gumb više ne postoji.
  useEffect(() => {
    const dialog = ref.current
    const active = document.activeElement
    // Safari dodirnuti gumb ne fokusira, nego fokus prebaci na sam dijalog.
    if (dialog?.open && (active === dialog || !dialog.contains(active))) dialog.querySelector('h2')?.focus({ preventScroll: true })
  }, [title])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-idle={idle || undefined}
      // Zakašnjeli događaj prethodnog zatvaranja ne smije zatvoriti ponovno otvoren dijalog.
      onClose={() => { if (!ref.current?.open) onClose() }}
      className={`${small ? 'small-dialog' : 'app-dialog'} m-auto max-h-[calc(100dvh-28px)] w-[min(440px,calc(100vw-28px))] rounded-dialog bg-solid p-[22px] text-ink shadow-dialog`}
    >
      <h2 id={titleId} tabIndex={-1} className="mb-4 text-[21px] outline-none">{title}</h2>
      {!small && <button type="button" aria-label="Zatvori" className="dialog-close" onClick={onClose}><Icon name="close" /></button>}
      {open && children}
    </dialog>
  )
}
