export type UpdateResult = 'current' | 'ready' | 'offline' | 'failed'

/** Čeka da se preuzeta verzija do kraja instalira. */
function installed(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state === 'redundant') resolve(false)
      else if (worker.state !== 'installing') resolve(true)
    }
    worker.addEventListener('statechange', check)
    check()
  })
}

/** Traži novu verziju. Preuzetu nudi UpdatePrompt, koji je i uključuje. */
export async function checkForUpdate(): Promise<UpdateResult> {
  // sw.js nije u predmemoriji, pa odgovor znači da veza stvarno radi; navigator.onLine to ne jamči.
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}sw.js`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    if (!response.ok) return 'failed'
  } catch {
    return 'offline'
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) return 'failed'
    await registration.update()
    // Prva instalacija: otvorena je upravo preuzeta verzija.
    if (!registration.active) return 'current'
    if (registration.waiting) return 'ready'
    if (registration.installing) return (await installed(registration.installing)) ? 'ready' : 'failed'
    return 'current'
  } catch {
    return navigator.onLine ? 'failed' : 'offline'
  }
}
