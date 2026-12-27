import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import { expect, test } from '@playwright/test'

/**
 * Prijelaz s ranije objavljene verzije: PREVIOUS_DIST je mapa s njezinim datotekama.
 * Obje se poslužuju redom s iste adrese, kao na GitHub Pagesu.
 */
const previous = process.env.PREVIOUS_DIST

const MIME: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}

let root: string
let server: Server

test.beforeEach(async () => {
  test.skip(!previous, 'PREVIOUS_DIST nije zadan')
  root = previous!
  server = createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://x').pathname.replace('/planer-2027/', '') || 'index.html'
    try {
      const body = await readFile(join(root, path))
      response.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'text/plain', 'cache-control': 'no-store' }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
})

test.afterEach(() => { server?.closeAllConnections(); server?.close() })

const dump = () => new Promise<Record<string, unknown[]>>((resolve, reject) => {
  const open = indexedDB.open('planer-2027')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result
    const names = [...db.objectStoreNames]
    const tx = db.transaction(names)
    const requests = names.map((n) => [n, tx.objectStore(n).getAll()] as const)
    tx.oncomplete = () => { db.close(); resolve(Object.fromEntries(requests.map(([n, r]) => [n, r.result]))) }
  }
})

test('ažuriranje s objavljene verzije čuva podatke', async ({ page }) => {
  const url = `http://localhost:${(server.address() as AddressInfo).port}/planer-2027/`
  await page.goto(`${url}#/dan/2027-01-14`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Četvrtak, 14. siječnja')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}))

  // Zapisi u svakoj tablici koju ekran Dan koristi, u obliku iz objavljene sheme.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('planer-2027')
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction([...db.objectStoreNames], 'readwrite')
      const categories = tx.objectStore('categories').getAll()
      categories.onsuccess = () => {
        const categoryId = categories.result.find((c) => c.name === 'Faks').id
        const date = '2027-01-14'
        tx.objectStore('tasks').put({ id: 't', title: 'Stari zapis', categoryId, date, createdAt: 1, updatedAt: 1 })
        tx.objectStore('dayNotes').put({ date, text: 'Stara bilješka', updatedAt: 1 })
        tx.objectStore('drinks').put({ id: 'd', date, ml: 700, createdAt: 1, updatedAt: 1 })
        tx.objectStore('sleep').put({ date, bedTime: '23:30', wakeTime: '07:00', updatedAt: 1 })
      }
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }))
  const before = await page.evaluate(dump)
  expect(before.categories).toHaveLength(7)

  root = 'dist'
  await page.reload() // stara verzija iz predmemorije pronalazi novu
  await page.getByRole('button', { name: 'Osvježi' }).click()

  await expect(page.getByRole('button', { name: /^Uredi: Stari zapis/ })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Bilješka' })).toHaveValue('Stara bilješka')
  await expect(page.getByRole('region', { name: 'San', exact: true })).toContainText('7 h 30 min')
  await expect(page.getByRole('region', { name: 'Tekućina' })).toContainText('700 / 2.000 ml')
  expect(await page.evaluate(dump)).toEqual(before)
})
