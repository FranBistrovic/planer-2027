import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { addTask, group, NOW, openDay, TODAY } from './helpers'

const card = (page: Page) => page.getByRole('region', { name: 'Sigurnosna kopija' })
const dialog = (page: Page) => page.getByRole('dialog')
const button = (page: Page, name: string) => card(page).getByRole('button', { name, exact: true })
const TITLE = 'Četvrtak, 14. siječnja'

/** Svi zapisi iz baze; međuspremnici kao popis bajtova. */
const dump = (page: Page, skip: string[] = []) => page.evaluate((skip) => new Promise<Record<string, unknown[]>>((resolve, reject) => {
  const open = indexedDB.open('planer-2027')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result
    const names = [...db.objectStoreNames].filter((n) => !skip.includes(n))
    const tx = db.transaction(names)
    const requests = names.map((n) => [n, tx.objectStore(n).getAll()] as const)
    tx.oncomplete = () => {
      db.close()
      const plain = (r: object) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof ArrayBuffer ? [...new Uint8Array(v)] : v]))
      resolve(Object.fromEntries(requests.map(([n, r]) => [n, r.result.map(plain)])))
    }
  }
}), skip)
const records = (page: Page) => dump(page, ['importBackup'])

/** Zapisi koje ovaj test ne unosi kroz ekran: događaji, knjige, stranice, korice, želje, novac i kino. */
const seedHidden = (page: Page) => page.evaluate(() => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('planer-2027')
  open.onsuccess = () => {
    const db = open.result
    const tx = db.transaction(['events', 'books', 'bookPages', 'covers', 'wishes', 'wishImages', 'moneyEntries', 'moneyPlaces', 'moneyTransfers', 'debts', 'repayments', 'deals', 'watched', 'posters'], 'readwrite')
    tx.objectStore('events').put({ id: 'e', title: 'Događaj', date: '2027-01-14', categoryId: 'k', studyKind: 'exam', excludedDates: [], updatedAt: 1 })
    tx.objectStore('books').put({ id: 'b', title: 'Knjiga', status: 'read', coverShade: 2, quotes: ['citat'], createdAt: 1, updatedAt: 1 })
    tx.objectStore('bookPages').put({ id: 'p', bookId: 'b', date: '2027-01-14', pages: 40, createdAt: 1, updatedAt: 1 })
    tx.objectStore('covers').put({ bookId: 'b', data: Uint8Array.from({ length: 40_000 }, (_, i) => i % 256).buffer, mime: 'image/jpeg', updatedAt: 1 })
    tx.objectStore('wishes').put({ id: 'z', kind: 'thing', title: 'Želja', url: 'https://example.com/', priceCents: 1250, shade: 3, createdAt: 1, updatedAt: 1 })
    tx.objectStore('moneyEntries').put({ id: 'n', kind: 'expense', amountCents: 1250, date: '2027-01-14', categoryId: 'k', createdAt: 1, updatedAt: 1 })
    tx.objectStore('moneyPlaces').put({ id: 'wallet', baseCents: 2000, updatedAt: 1 })
    tx.objectStore('moneyTransfers').put({ id: 'm', from: 'account', to: 'wallet', amountCents: 500, date: '2027-01-14', createdAt: 1, updatedAt: 1 })
    tx.objectStore('debts').put({ id: 'd', direction: 'owe', person: 'Osoba', amountCents: 900, date: '2027-01-14', createdAt: 1, updatedAt: 1 })
    tx.objectStore('repayments').put({ id: 'r', debtId: 'd', amountCents: 400, date: '2027-01-14', createdAt: 1, updatedAt: 1 })
    tx.objectStore('deals').put({ id: 'o', kind: 'mine', title: 'Dogovor', createdAt: 1, updatedAt: 1 })
    tx.objectStore('wishImages').put({ wishId: 'z', data: Uint8Array.from({ length: 30_001 }, (_, i) => (i * 7) % 256).buffer, mime: 'image/jpeg', updatedAt: 1 })
    tx.objectStore('watched').put({ id: 'g', kind: 'series', title: 'Serija', seasons: [{ id: 's', number: 1, rating: 5 }], companions: ['Đurđa'], shade: 3, createdAt: 1, updatedAt: 1 })
    tx.objectStore('posters').put({ watchedId: 'g', data: Uint8Array.from({ length: 35_002 }, (_, i) => (i * 11) % 256).buffer, mime: 'image/jpeg', updatedAt: 1 })
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  }
}))

const eraseEverything = async (page: Page) => {
  await page.goto('about:blank')
  await page.goto('manifest.webmanifest') // ista domena, ali bez otvorene baze
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('planer-2027')
    request.onsuccess = () => resolve()
    request.onerror = request.onblocked = () => reject(new Error('baza nije obrisana'))
  }))
}

type Share = 'ok' | 'AbortError' | 'NotAllowedError'

/** Zamjena za iPadov izbornik za dijeljenje; `outcomes` su ishodi redom. */
const fakeShare = (page: Page, outcomes: Share[]) => page.addInitScript((outcomes) => {
  const shared: string[] = []
  Object.assign(window, { shared })
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 })
  Object.defineProperty(navigator, 'canShare', { value: () => true })
  Object.defineProperty(navigator, 'share', {
    value: async ({ files: [file], ...rest }: { files: File[] }) => {
      shared.push(JSON.stringify([file.name, file.type, Object.keys(rest), await file.text()]))
      const outcome = outcomes.shift() ?? 'ok'
      if (outcome !== 'ok') throw new DOMException('', outcome)
    },
  })
}, outcomes)

/** Bez dijeljenja, kao na laptopu. */
const noShare = (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))

async function download(page: Page) {
  const started = page.waitForEvent('download')
  await button(page, 'Spremi kopiju').click()
  const file = await started
  await expect(card(page)).toContainText('Kopija je spremljena.')
  return { name: file.suggestedFilename(), json: await readFile(await file.path(), 'utf8') }
}

const choose = (page: Page, json: string) =>
  card(page).getByLabel('Datoteka s kopijom').setInputFiles({ name: 'kopija.json', mimeType: 'application/json', buffer: Buffer.from(json) })

test.beforeEach(async ({ page }) => { await page.clock.install({ time: NOW }) })

test('cijeli krug: unos, izvoz, brisanje svega, uvoz i povratak', { tag: '@oba' }, async ({ page }) => {
  // Najdulji test; WebKit pod opterećenjem treba više od zadanih 30 s.
  test.setTimeout(90_000)
  await noShare(page)
  await openDay(page, TODAY, TITLE)
  await addTask(page, 'Faks', 'Prva obaveza', '14:30')
  await addTask(page, 'Posao', 'Druga obaveza')
  await page.getByRole('checkbox', { name: 'Gotovo: Druga obaveza' }).click()
  await page.getByRole('button', { name: 'Dodaj 300 ml' }).click()
  await page.getByRole('textbox', { name: 'Bilješka' }).fill('Bilješka čćđšž')
  await page.getByLabel('Točno vrijeme odlaska na spavanje').fill('23:30')
  await page.getByLabel('Točno vrijeme buđenja').fill('07:00')
  await page.getByRole('button', { name: 'Upiši korake' }).click()
  await dialog(page).getByLabel('Ukupan broj koraka za dan').fill('8200')
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('region', { name: 'Koraci' })).toContainText('8.200')
  await page.getByRole('radio', { name: 'Dobro' }).check()
  await page.getByLabel('Rečenica uz raspoloženje').fill('Rečenica čćđšž')
  await page.getByRole('button', { name: 'Dodaj trening' }).click()
  await dialog(page).locator('button[type=submit]').click()
  await seedHidden(page)

  await page.goto('#/postavke')
  await page.getByRole('textbox', { name: 'Ime za pozdrav' }).fill(' Test ')
  await page.getByRole('region', { name: 'Ime za pozdrav' }).getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByText('Ime je spremljeno')).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj lijek' }).click()
  await dialog(page).getByLabel('Naziv').fill('Lijek A')
  await dialog(page).getByRole('checkbox', { name: 'Ujutro' }).check()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('button', { name: 'Uredi lijek: Lijek A' })).toBeVisible()
  await openDay(page, TODAY, TITLE)
  await expect(page.getByText('Dobar dan, Test')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Uzeto: Lijek A, ujutro' }).click()
  await expect(page.getByText(/uzeto u/)).toBeVisible()

  await page.goto('#/postavke')
  await expect(card(page)).toContainText('Još nema nijedne kopije.')
  await expect(card(page)).toContainText('Datoteka nije šifrirana i sadrži osobne podatke')
  await expect(button(page, 'Vrati stanje prije uvoza')).toHaveCount(0)
  const { name, json } = await download(page)
  expect(name).toBe('planer-2027-kopija-2027-01-14-10-00.json')
  await expect(card(page)).toContainText('Zadnja kopija: 14. siječnja 2027. u 10:00')
  const before = await records(page)
  for (const [table, rows] of Object.entries(before)) expect(rows.length, table).toBeGreaterThan(0)

  await eraseEverything(page)
  await openDay(page, TODAY, TITLE)
  await expect(page.getByText('Nemaš obaveza')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Uredi: / })).toHaveCount(0)
  await addTask(page, 'Zabava', 'Uneseno poslije')
  await page.goto('#/postavke')
  const fresh = await records(page)

  await choose(page, json)
  const count = Object.entries(before).reduce((sum, [table, rows]) => sum + (table === 'settings' ? 0 : rows.length), 0)
  await expect(dialog(page)).toContainText('14. siječnja 2027. u 10:00')
  await expect(dialog(page)).toContainText(`Broj zapisa${count}`)
  await expect(dialog(page)).toContainText('zamjenjuje sve podatke')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await expect(dialog(page)).toBeHidden()
  expect(await records(page)).toEqual(fresh)

  await choose(page, json)
  await dialog(page).getByRole('button', { name: 'Zamijeni podatke' }).click()
  await expect(card(page)).toContainText('Podaci su vraćeni iz kopije.')
  await expect(page.getByRole('textbox', { name: 'Ime za pozdrav' })).toHaveValue('Test')
  await expect(page.getByRole('button', { name: 'Uredi lijek: Lijek A' })).toBeVisible()
  const after = await records(page)
  expect(Object.keys(after)).toEqual(Object.keys(before))
  for (const table of Object.keys(before)) expect(after[table], table).toEqual(before[table])
  await openDay(page, TODAY, TITLE)
  await expect(group(page, 'Faks').getByRole('button', { name: /^Uredi: Prva obaveza/ })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Bilješka' })).toHaveValue('Bilješka čćđšž')
  await expect(page.getByRole('region', { name: 'Koraci' })).toContainText('8.200')
  await expect(page.getByRole('radio', { name: 'Dobro' })).toBeChecked()
  await expect(page.getByLabel('Rečenica uz raspoloženje')).toHaveValue('Rečenica čćđšž')

  await page.goto('#/postavke')
  await button(page, 'Vrati stanje prije uvoza').click()
  await expect(dialog(page)).toContainText('bit će izgubljeno')
  await dialog(page).getByRole('button', { name: 'Zamijeni podatke' }).click()
  await expect(card(page)).toContainText('Vraćeno je stanje prije uvoza.')
  expect(await records(page)).toEqual(fresh)
  await page.reload()
  await expect(button(page, 'Vrati stanje prije uvoza')).toBeVisible()
  expect(await records(page)).toEqual(fresh)
})

test('neispravne datoteke ne mijenjaju podatke', { tag: '@oba' }, async ({ page }) => {
  await noShare(page)
  await openDay(page, TODAY, TITLE)
  await addTask(page, 'Faks', 'Prva obaveza')
  await page.goto('#/postavke')
  const { json } = await download(page)
  const before = await dump(page)
  const raw = JSON.parse(json)
  const { tasks: _, ...withoutTasks } = raw.data
  for (const [bad, message] of [
    ['', 'oštećena'],
    ['nije JSON', 'oštećena'],
    [json.slice(0, json.length / 2), 'oštećena'],
    [JSON.stringify({ ...raw, data: withoutTasks }), 'oštećena'],
    [JSON.stringify({ ...raw, schemaVersion: 99 }), 'novije verzije'],
  ]) {
    await choose(page, bad)
    await expect(card(page).getByRole('status')).toContainText(message)
    await expect(card(page).getByRole('status')).toContainText('Tvoji podaci nisu promijenjeni.')
    await expect(dialog(page)).toHaveCount(0)
    expect(await dump(page)).toEqual(before)
  }
  // Nakon neispravne ispravna i dalje prolazi.
  await choose(page, json)
  await expect(dialog(page)).toBeVisible()
})

test('iPad: dijeljenje, odustajanje i ponovni dodir', { tag: '@oba' }, async ({ page }) => {
  await fakeShare(page, ['AbortError', 'NotAllowedError', 'ok'])
  await page.goto('#/postavke')
  await button(page, 'Spremi kopiju').click()
  await expect(card(page)).toContainText('Spremanje je prekinuto')
  await expect(card(page)).toContainText('Još nema nijedne kopije.')

  await button(page, 'Spremi kopiju').click()
  await expect(card(page)).toContainText('Još jednom dodirni „Spremi kopiju”.')
  await expect(card(page)).toContainText('Još nema nijedne kopije.')

  await button(page, 'Spremi kopiju').click()
  await expect(card(page)).toContainText('Zadnja kopija: 14. siječnja 2027. u 10:00')
  const shared = (await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).map((s) => JSON.parse(s))
  expect(shared).toHaveLength(3)
  // Treći dodir dijeli već pripremljenu datoteku, i to samo nju, bez teksta ili naslova.
  expect(shared[2]).toEqual(shared[1])
  expect(shared[2].slice(0, 3)).toEqual(['planer-2027-kopija-2027-01-14-10-00.json', 'application/json', []])

  await choose(page, shared[2][3])
  await expect(dialog(page)).toContainText('14. siječnja 2027. u 10:00')
})

test('ime se može promijeniti i ukloniti', async ({ page }) => {
  await page.goto('#/postavke')
  const field = page.getByRole('textbox', { name: 'Ime za pozdrav' })
  await expect(field).toHaveValue('')
  for (const [value, greeting] of [['Test', 'Dobar dan, Test'], ['', 'Dobar dan']]) {
    await field.fill(value)
    await field.press('Enter')
    await expect(page.getByText(value ? 'Ime je spremljeno' : 'Pozdrav je bez imena')).toBeVisible()
    await openDay(page, TODAY, TITLE)
    await expect(page.getByText(greeting, { exact: true })).toBeVisible()
    await page.goto('#/postavke')
    await expect(field).toHaveValue(value)
  }
})
