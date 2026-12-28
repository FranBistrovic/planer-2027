import { useSyncExternalStore, type ComponentProps } from 'react'
import type { Undo } from '../data/types'
import { Icon } from './icons'

interface Toast {
  id: number
  text: string
  undo?: () => void
  /** Druga ponuđena radnja, npr. "Usporedi". */
  action?: { label: string; run: () => void }
}

let toasts: Toast[] = []
let nextId = 0
const listeners = new Set<() => void>()

function set(next: Toast[]) {
  toasts = next
  listeners.forEach((notify) => notify())
}

const dismiss = (id: number) => set(toasts.filter((t) => t.id !== id))

/** Obična poruka zamjenjuje prethodnu, a ona s "Poništi" ostaje svojih nekoliko sekundi. */
export function showToast(text: string, undo?: () => void, action?: Toast['action']) {
  const id = nextId++
  set([...toasts.filter((t) => t.undo || t.action), { id, text, undo, action }])
  setTimeout(() => dismiss(id), undo || action ? 7000 : 3500)
}

/** Dok se nudi "Poništi", tuđe promjene čekaju. */
export const canUndo = () => toasts.some((t) => t.undo)

/** Nakon zamjene svih podataka staro "Poništi" više ne smije ništa vratiti. */
export const clearUndo = () => set(toasts.filter((t) => !t.undo))

/** Javlja ako spremanje nije uspjelo. Vraća je li uspjelo. */
export async function saved(write: Promise<unknown>): Promise<boolean> {
  try {
    await write
    return true
  } catch (error) {
    console.error(error)
    showToast('Spremanje nije uspjelo. Pokušaj ponovno.')
    return false
  }
}

/** Sprema promjenu i nudi "Poništi". Vraća je li uspjelo. */
export async function withUndo<T>(work: Promise<T>, undoOf: (result: T) => Undo, message: (result: T) => string): Promise<boolean> {
  if (!(await saved(work))) return false
  const result = await work
  showToast(message(result), () => { void saved(undoOf(result)()) })
  return true
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const ToastButton = (props: ComponentProps<'button'>) => (
  <button
    type="button"
    className="flex min-h-11 items-center gap-1.5 rounded-button px-3 font-semibold whitespace-nowrap underline underline-offset-4 focus-visible:-outline-offset-2 focus-visible:outline-current"
    {...props}
  />
)

export function Toaster() {
  const shown = useSyncExternalStore(subscribe, () => toasts)
  return (
    <div role="status" className="grid justify-items-center gap-2">
      {shown.map(({ id, text, undo, action }) => (
        <div key={id} className="flex min-h-12 items-center gap-2 rounded-nav bg-ink pr-2 pl-[18px] text-solid">
          <p className={undo || action ? '' : 'py-3 pr-2.5 text-center'}>{text}</p>
          {undo && <ToastButton onClick={() => { dismiss(id); undo() }}><Icon name="undo" className="size-[18px]" />Poništi</ToastButton>}
          {action && <ToastButton onClick={() => { dismiss(id); action.run() }}>{action.label}</ToastButton>}
        </div>
      ))}
    </div>
  )
}
