import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { serveApp } from './server'

/**
 * Prijelaz s ranije objavljene verzije: PREVIOUS_DIST je mapa s njezinim datotekama.
 * Obje se poslužuju redom s iste adrese, kao na GitHub Pagesu.
 */
const previous = process.env.PREVIOUS_DIST

let app: Awaited<ReturnType<typeof serveApp>>

test.afterEach(() => app?.close())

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

test('ažuriranje s objavljene verzije čuva podatke', { tag: '@oba' }, async ({ page }) => {
  test.skip(!previous, 'PREVIOUS_DIST nije zadan')
  app = await serveApp(previous!)
  await page.goto(`${app.url}#/dan/2027-01-14`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('main header time')).toHaveText('Četvrtak, 14. siječnja')
  await expect(page.getByRole('heading', { name: 'Obaveze' })).toBeVisible()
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
        tx.objectStore('tasks').put({ id: 't2', title: 'Stara gotova', categoryId, date, note: 'x', doneDate: date, createdAt: 2, updatedAt: 2 })
        tx.objectStore('tasks').put({ id: 't3', title: 'Stara bez datuma', categoryId, createdAt: 3, updatedAt: 3 })
        tx.objectStore('dayNotes').put({ date, text: 'Stara bilješka', updatedAt: 1 })
        tx.objectStore('drinks').put({ id: 'd', date, ml: 700, createdAt: 1, updatedAt: 1 })
        tx.objectStore('goals').put({ from: '0001-01-01', sleepGoalMin: 480, waterGoalMl: 1800, stepGoal: 9000, updatedAt: 1 })
        tx.objectStore('steps').put({ date, count: 4200, updatedAt: 1 })
        tx.objectStore('moods').put({ date, score: 4, updatedAt: 1 })
        tx.objectStore('events').put({ id: 'e', title: 'Stari događaj', categoryId, date, excludedDates: [], updatedAt: 1 })
        tx.objectStore('books').put({ id: 'b', title: 'Stara knjiga', status: 'read', coverShade: 2, quotes: ['citat'], createdAt: 1, updatedAt: 1 })
        tx.objectStore('bookPages').put({ id: 'p', bookId: 'b', date, pages: 40, createdAt: 1, updatedAt: 1 })
        tx.objectStore('covers').put({ bookId: 'b', data: new Uint8Array([1, 2, 3]).buffer, mime: 'image/jpeg', updatedAt: 1 })
        tx.objectStore('wishes').put({ id: 'z', kind: 'travel', title: 'Stara želja', priceCents: 1250, shade: 3, createdAt: 1, updatedAt: 1 })
        tx.objectStore('wishImages').put({ wishId: 'z', data: new Uint8Array([4, 5]).buffer, mime: 'image/jpeg', updatedAt: 1 })
        tx.objectStore('watched').put({ id: 'g', kind: 'film', title: 'Stari film', rating: 4, shade: 2, createdAt: 1, updatedAt: 1 })
        tx.objectStore('posters').put({ watchedId: 'g', data: new Uint8Array([6, 7]).buffer, mime: 'image/jpeg', updatedAt: 1 })
        tx.objectStore('moneyCategories').put({ id: 'nk', name: 'Stara kategorija', kind: 'income', icon: 'star', shade: 2, order: 99, updatedAt: 1 })
        const settings = tx.objectStore('settings').get('settings')
        settings.onsuccess = () => tx.objectStore('settings').put({ ...settings.result, name: 'Test', theme: 'tamna' })
        tx.objectStore('sleep').put({ date, bedTime: '23:30', wakeTime: '07:00', updatedAt: 1 })
      }
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }))
  const before = await page.evaluate(dump)
  expect(before.categories).toHaveLength(7)

  app.publish({ root: 'dist' })
  await page.reload() // stara verzija iz predmemorije pronalazi novu
  await page.getByRole('button', { name: 'Osvježi' }).click()
  // Stara verzija prikazuje iste podatke, pa prvo treba potvrditi da radi nova.
  const script = /assets\/index-[^"]+\.js/.exec(await readFile('dist/index.html', 'utf8'))![0]
  await expect(page.locator(`script[src$="${script}"]`)).toHaveCount(1)

  await expect(page.getByRole('button', { name: /^Uredi: Stari zapis/ })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Gotovo: Stara gotova' })).toBeChecked()
  await expect(page.getByRole('textbox', { name: 'Bilješka' })).toHaveValue('Stara bilješka')
  await expect(page.getByRole('region', { name: 'San', exact: true })).toContainText('7 h 30 min')
  await expect(page.getByRole('region', { name: 'Tekućina' })).toContainText('700 / 1.800 ml')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await page.evaluate(dump)).toEqual(before)

  // Stari se zapisi vide na novom ekranu, a novi unos ih ne mijenja.
  await page.getByRole('link', { name: 'Faks', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Uredi: Stari zapis/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Uredi događaj: Stari događaj/ })).toBeVisible()
  await page.goto(`${app.url}#/tjedan/2027-01-11`)
  await expect(page.getByRole('button', { name: /^Faks: Stari događaj, cijeli dan/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Prosječan san' })).toContainText('7 h 30 min')
  await page.goto(`${app.url}#/raspolozenje/2027-01`)
  await expect(page.getByRole('link', { name: /^Četvrtak, 14\. siječnja.*: Dobro$/ })).toBeVisible()
  await page.getByRole('link', { name: 'Knjižnica' }).click()
  await expect(page.getByRole('region', { name: 'Polica' }).getByRole('link', { name: 'Stara knjiga' })).toBeVisible()
  await page.getByRole('link', { name: 'Želje' }).click()
  await expect(page.getByRole('region', { name: 'Putovanja' }).getByRole('link', { name: 'Stara želja' })).toBeVisible()
  await page.getByRole('link', { name: 'Novac' }).click()
  await page.getByRole('button', { name: 'Dodaj trošak' }).click()
  await page.getByLabel('Iznos u eurima').fill('12,50')
  await page.getByRole('radio', { name: 'Hrana' }).check()
  await page.getByRole('dialog').getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('button', { name: /^Uredi trošak: Hrana/ })).toBeVisible()
  await page.getByRole('link', { name: 'Kino' }).click()
  await page.getByRole('button', { name: 'Dodaj film ili seriju' }).click()
  await page.getByLabel('Naslov').fill('Novi film')
  await page.getByRole('dialog').getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('link', { name: 'Novi film, film' })).toBeVisible()
  await page.getByRole('link', { name: 'Postavke' }).click()
  await page.getByRole('button', { name: 'Dodaj lijek' }).click()
  await page.getByLabel('Naziv').fill('Lijek A')
  await page.getByRole('radio', { name: 'Po potrebi' }).check()
  await page.getByRole('dialog').getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('button', { name: 'Uredi lijek: Lijek A' })).toBeVisible()
  const after = await page.evaluate(dump)
  expect(after.medications).toHaveLength(1)
  expect(after.moneyEntries).toMatchObject([{ kind: 'expense', amountCents: 1250 }])
  expect(after.watched).toHaveLength(2)
  expect(after.watched).toEqual(expect.arrayContaining([...before.watched, expect.objectContaining({ kind: 'film', title: 'Novi film' })]))
  const unchanged = { medications: [], medicationPlans: [], moneyEntries: [], watched: before.watched }
  expect({ ...after, ...unchanged }).toEqual(before)
})

test('Provjeri ažuriranje: najnovija, bez interneta, nova verzija', { tag: '@oba' }, async ({ page, context }) => {
  app = await serveApp('dist')
  await page.goto(app.url)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}))
  await page.reload()
  await page.getByRole('link', { name: 'Postavke' }).click()
  const card = page.getByRole('region', { name: 'Verzija' })
  const button = card.getByRole('button', { name: 'Provjeri ažuriranje' })
  await expect(card).toContainText(/\d+\.\d+\.\d+ \([0-9a-f]{7}\)/)

  await button.click()
  await expect(card).toContainText('Imaš najnoviju verziju.')

  await context.setOffline(true)
  await button.click()
  await expect(card).toContainText('Nema interneta')
  await context.setOffline(false)

  app.publish({ swSuffix: '\n// nova objava' })
  await button.click()
  await expect(card).toContainText('Nova verzija je spremna.')
  await page.getByRole('button', { name: 'Osvježi' }).click()
  await expect(page.getByRole('button', { name: 'Osvježi' })).toHaveCount(0)
  await button.click()
  await expect(card).toContainText('Imaš najnoviju verziju.')
})

test('Provjeri ažuriranje: nedostupan poslužitelj ne izgleda kao najnovija verzija', { tag: '@oba' }, async ({ page }) => {
  app = await serveApp('dist')
  await page.goto(`${app.url}#/postavke`)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}))
  app.publish({ root: 'nepostojeca-mapa' })
  await page.getByRole('button', { name: 'Provjeri ažuriranje' }).click()
  await expect(page.getByText('Provjera nije uspjela.')).toBeVisible()
  app.close()
  await page.getByRole('button', { name: 'Provjeri ažuriranje' }).click()
  await expect(page.getByText('Nema interneta')).toBeVisible()
})
