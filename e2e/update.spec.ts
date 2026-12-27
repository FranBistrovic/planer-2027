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

test('ažuriranje s objavljene verzije čuva podatke', async ({ page }) => {
  test.skip(!previous, 'PREVIOUS_DIST nije zadan')
  app = await serveApp(previous!)
  await page.goto(`${app.url}#/dan/2027-01-14`)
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
        tx.objectStore('tasks').put({ id: 't2', title: 'Stara gotova', categoryId, date, note: 'x', doneDate: date, createdAt: 2, updatedAt: 2 })
        tx.objectStore('tasks').put({ id: 't3', title: 'Stara bez datuma', categoryId, createdAt: 3, updatedAt: 3 })
        tx.objectStore('dayNotes').put({ date, text: 'Stara bilješka', updatedAt: 1 })
        tx.objectStore('drinks').put({ id: 'd', date, ml: 700, createdAt: 1, updatedAt: 1 })
        // Vlastiti ciljevi moraju prijeći u novu tablicu.
        const settings = tx.objectStore('settings').get('settings')
        settings.onsuccess = () => tx.objectStore('settings').put({ ...settings.result, waterGoalMl: 1800, name: 'Test' })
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
  const { sleepGoalMin, waterGoalMl, ...settings } = before.settings[0] as Record<string, unknown>
  const migrated = {
    ...before,
    settings: [settings],
    goals: [{ from: '0001-01-01', sleepGoalMin, waterGoalMl, stepGoal: 10_000, updatedAt: expect.any(Number) }],
    steps: [],
    moods: [],
  }
  expect(waterGoalMl).toBe(1800)
  expect(await page.evaluate(dump)).toEqual(migrated)

  // Nove tablice odmah rade, a stari zapisi i dalje ostaju netaknuti.
  await page.getByRole('radio', { name: 'Dobro' }).check()
  await expect(page.getByLabel('Rečenica uz raspoloženje')).toBeVisible()
  await page.getByRole('link', { name: 'Postavke' }).click()
  await page.getByRole('button', { name: 'Dodaj lijek' }).click()
  await page.getByLabel('Naziv').fill('Lijek A')
  await page.getByRole('radio', { name: 'Po potrebi' }).check()
  await page.getByRole('dialog').getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('button', { name: 'Uredi lijek: Lijek A' })).toBeVisible()
  const after = await page.evaluate(dump)
  expect(after.medications).toHaveLength(1)
  expect(after.moods).toMatchObject([{ date: '2027-01-14', score: 4 }])
  const unchanged = { medications: [], medicationPlans: [], moods: [] }
  expect({ ...after, ...unchanged }).toEqual(migrated)
})

test('Provjeri ažuriranje: najnovija, bez interneta, nova verzija', async ({ page, context }) => {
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

test('Provjeri ažuriranje: nedostupan poslužitelj ne izgleda kao najnovija verzija', async ({ page }) => {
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
