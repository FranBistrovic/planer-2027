import { useSyncExternalStore } from 'react'

let message = ''
let timer: ReturnType<typeof setTimeout>
const listeners = new Set<() => void>()

function set(next: string) {
  message = next
  listeners.forEach((notify) => notify())
}

export function showToast(text: string) {
  set(text)
  clearTimeout(timer)
  timer = setTimeout(() => set(''), 3500)
}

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

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function Toaster() {
  const text = useSyncExternalStore(subscribe, () => message)
  return (
    <div role="status">
      {text && <p className="rounded-nav bg-ink px-[18px] py-3 text-center text-solid">{text}</p>}
    </div>
  )
}
