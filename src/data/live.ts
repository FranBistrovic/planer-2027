import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'

const cache = new Map<string, unknown>()

/**
 * Živi upit koji pamti zadnji rezultat za svaki ključ, pa se ekran pri povratku
 * iscrta odmah, bez čekanja baze. `undefined` samo dok se ključ prvi put učitava;
 * nikad ne vraća rezultat drugog ključa. Ključ mora sadržavati sve o čemu upit ovisi.
 */
export function useLive<T>(key: string, query: () => Promise<T>): T | undefined {
  const [, setVersion] = useState(0)
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({
      next: (value) => {
        cache.set(key, value)
        setVersion((v) => v + 1)
      },
      // Greška se baca pri iscrtavanju, da je prikaže zaslon za greške.
      error: (error) => setVersion(() => { throw error }),
    })
    return () => subscription.unsubscribe()
  }, [key])
  return cache.get(key) as T | undefined
}
