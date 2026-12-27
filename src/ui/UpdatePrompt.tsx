import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './Button'

/** Nova verzija se uključuje tek na dodir, da se ne izgubi započet unos. */
export function UpdatePrompt() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_url, r) => setRegistration(r),
  })

  // Aplikacija s Home Screena danima se ne učitava iznova, pa sama traži novu verziju.
  useEffect(() => {
    if (!registration) return
    const check = () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [registration])

  return (
    <div role="status" className="fixed bottom-[calc(var(--inset-bottom)+12px)] left-1/2 z-10 -translate-x-1/2">
      {needRefresh && (
        <div className="flex items-center gap-3 rounded-card bg-solid py-2 pr-2 pl-[18px] whitespace-nowrap shadow-dialog">
          Dostupna je nova verzija
          <Button variant="primary" className="px-4" onClick={() => updateServiceWorker()}>Osvježi</Button>
        </div>
      )}
    </div>
  )
}
