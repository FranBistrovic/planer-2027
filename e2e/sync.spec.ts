import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { layoutProblems, put, read, seed } from './helpers'
import { look } from './look'

test.use({ baseURL: process.env.E2E_DEV_URL })

const TITLE = 'Vrlo tajna obaveza'
const card = (page: Page) => page.getByRole('region', { name: 'Sinkronizacija' })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })
const titles = async (page: Page) => (await read(page, 'tasks')).map((t) => t.title).sort()

interface Inspection { rows: number; pushes: number[]; blobWrites: number; received: string }
const inspect = async (email: string): Promise<Inspection> => (await fetch(`${process.env.E2E_CLOUD_URL}/inspect/${email}`)).json()

let errors: string[]
let email: string
let contexts: BrowserContext[]
test.beforeEach(() => {
  errors = []
  contexts = []
  email = `osoba-${randomUUID()}@primjer.test`
})
test.afterEach(async () => {
  for (const context of contexts) await context.close()
  expect(errors).toEqual([])
})

/** Zaseban uređaj sa svojim podacima. */
async function device(browser: Browser, info: TestInfo, size?: { width: number; height: number }): Promise<Page> {
  const { viewport, hasTouch, deviceScaleFactor } = info.project.use
  const context = await browser.newContext({ baseURL: process.env.E2E_DEV_URL, viewport: size ?? viewport, hasTouch: hasTouch || !!size, deviceScaleFactor, locale: 'hr-HR', timezoneId: 'Europe/Zagreb', acceptDownloads: true })
  contexts.push(context)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message))
  // Bez lažnog sata: njegove datume Dexie pri spremanju prijave ne prepoznaje.
  return page
}

async function signIn(page: Page) {
  await page.goto('#/postavke')
  await card(page).getByRole('button', { name: 'Uključi sinkronizaciju' }).click()
  await dialog(page, 'Uključi sinkronizaciju').getByRole('button', { name: 'Spremi kopiju i nastavi' }).click()
  await dialog(page, 'Prijava').getByLabel('E-mail').fill(email)
  await page.getByRole('button', { name: 'Pošalji kod' }).click()
  await dialog(page, 'Upiši kod iz e-maila').getByLabel('Kod', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Prijavi se' }).click()
}

/** Uključuje prvi uređaj i vraća ključ. */
async function enableFirst(page: Page): Promise<string> {
  await signIn(page)
  await expect(dialog(page, 'Spremi ključ')).toBeVisible()
  const key = (await dialog(page, 'Spremi ključ').getByLabel('Ključ', { exact: true }).locator('span').allTextContents()).join('-')
  await page.getByRole('button', { name: 'Ključ je spremljen' }).click()
  await dialog(page, 'Provjeri ključ').getByLabel('Zadnja 4 znaka').fill(key.slice(-4).toLowerCase())
  await page.getByRole('button', { name: 'Uključi', exact: true }).click()
  await expect(card(page)).toContainText('Sve je usklađeno')
  await expect(page.getByRole('dialog')).toBeHidden()
  return key
}

async function enableSecond(page: Page, key: string) {
  await signIn(page)
  await dialog(page, 'Upiši ključ').getByLabel('Ili prepiši ključ').fill(key)
  await page.getByRole('button', { name: 'Preuzmi planer' }).click()
  await expect(card(page)).toContainText('Sve je usklađeno')
}

/** Mijenja obavezu izravno u bazi, kao što to radi obrazac. */
const rename = (page: Page, title: string) => page.evaluate(async (title) => {
  const path = '/planer-2027/src/data/tasks.ts'
  const { updateTask } = await import(/* @vite-ignore */ path)
  await updateTask('t', { title })
}, title)

/** Veća od 4 KB, pa ide u pohranu za slike. */
const IMAGE = Buffer.from(Array.from({ length: 12_000 }, (_, i) => (i * 31 + (i >> 5)) % 256))
const TASKS = { tasks: [{ id: 't', title: TITLE, category: 'Zabava', date: '2027-01-14' }], dayNotes: [{ date: '2027-01-14', text: 'Tajna bilješka' }] }
/** Na poslužitelj se šalje skupno, pa promjena putuje nekoliko sekundi. */
const ARRIVES = { timeout: 15_000 }

test('planer se prenosi na drugi uređaj i natrag, a poslužitelj ne vidi ništa čitljivo', { tag: '@oba' }, async ({ browser }, info) => {
  test.setTimeout(60_000)
  const a = await device(browser, info)
  await seed(a, TASKS)
  await put(a, { wishes: [{ id: 'w', kind: 'travel', title: 'Tajno putovanje', shade: 1 }], wishImages: [{ wishId: 'w', mime: 'image/jpeg', data: IMAGE.toString('base64') }] })
  const key = await enableFirst(a)
  // Ključ prelazi QR kodom, kao kad se iPhoneom slika zaslon iPada.
  await card(a).getByRole('button', { name: 'Prikaži ključ' }).click()
  const photo = await dialog(a, 'Ključ').screenshot()
  await a.keyboard.press('Escape')
  const b = await device(browser, info)
  await b.goto('')
  await signIn(b)
  await b.getByLabel('Fotografija QR koda').setInputFiles({ name: 'kljuc.png', mimeType: 'image/png', buffer: photo })
  await expect(dialog(b, 'Upiši ključ').getByLabel('Ili prepiši ključ')).toHaveValue(key)
  await b.getByRole('button', { name: 'Preuzmi planer' }).click()
  await expect(card(b)).toContainText('Sve je usklađeno')
  expect(await titles(b)).toEqual([TITLE])
  const imageOf = (page: Page) => page.evaluate(() => new Promise<number[]>((resolve) => {
    const open = indexedDB.open('planer-2027')
    open.onsuccess = () => {
      const get = open.result.transaction('wishImages').objectStore('wishImages').get('w')
      get.onsuccess = () => { open.result.close(); resolve([...new Uint8Array(get.result?.data)]) }
    }
  }))
  expect(Buffer.from(await imageOf(b)).equals(IMAGE)).toBe(true)
  expect(await read(b, 'categories')).toEqual(await read(a, 'categories'))

  await rename(b, 'Promijenjeno na drugom')
  await expect.poll(() => titles(a), ARRIVES).toEqual(['Promijenjeno na drugom'])

  // Izmjena teksta ne šalje sliku ponovno.
  expect((await inspect(email)).blobWrites).toBe(1)
  await a.evaluate(async () => {
    const path = '/planer-2027/src/data/wishes.ts'
    const { saveWish } = await import(/* @vite-ignore */ path)
    await saveWish('w', { kind: 'travel', title: 'Novi naslov', shade: 1 })
  })
  await expect.poll(async () => (await read(b, 'wishes'))[0].title, ARRIVES).toBe('Novi naslov')
  expect((await inspect(email)).blobWrites).toBe(1)

  const { received, rows } = await inspect(email)
  expect(rows).toBeGreaterThan(20)
  for (const word of [TITLE, 'Promijenjeno', 'Tajna', 'tasks', 'Faks', '2027-01', key, key.replaceAll('-', '')]) {
    expect(received).not.toContain(word)
    expect(received).not.toContain(Buffer.from(word).toString('base64').slice(0, -3))
  }

  // Isključivanje ostavlja sve podatke, a promjene više ne putuju.
  await card(b).getByRole('button', { name: 'Isključi' }).click()
  await dialog(b, 'Isključi sinkronizaciju').getByRole('button', { name: 'Isključi' }).click()
  await expect(card(b)).toContainText('Svi podaci ostali su na ovom uređaju.')
  expect(await titles(b)).toEqual(['Promijenjeno na drugom'])
  expect((await b.evaluate(() => indexedDB.databases())).map((d) => d.name)).toEqual(['planer-2027'])
  await b.reload()
  await expect(card(b)).toContainText('Isključena')
})

test('bez mreže promjene čekaju, ode samo zadnje stanje, a sukob se može usporediti', { tag: '@oba' }, async ({ browser }, info) => {
  test.setTimeout(60_000)
  const a = await device(browser, info)
  await seed(a, TASKS)
  const key = await enableFirst(a)
  const b = await device(browser, info)
  await b.goto('')
  await enableSecond(b, key)
  await contexts[0].setOffline(true)
  await rename(a, 'Jedan')
  await rename(a, 'Dva')
  await expect(card(a)).toContainText('1 promjena čeka internet', ARRIVES)
  await rename(a, 'Ranija verzija')
  // Nakon ponovnog otvaranja i dalje čeka: baza oblaka ne smije ostati bez nje.
  await a.waitForTimeout(3500)
  await b.waitForTimeout(100)
  await rename(b, 'Kasnija verzija')
  await expect.poll(async () => (await inspect(email)).pushes.at(-1), ARRIVES).toBe(1)
  await contexts[0].setOffline(false)
  for (const page of [a, b]) {
    await expect.poll(() => titles(page), ARRIVES).toEqual(['Kasnija verzija'])
    await expect(card(page)).toContainText('Sačuvane verzije: 1', ARRIVES)
  }
  const { pushes } = await inspect(email)
  expect(pushes.reduce((x, y) => x + y)).toBeLessThan(40)

  await expect(b.getByText('Obaveza je promijenjena na oba uređaja')).not.toHaveCount(0)
  await card(b).getByRole('button', { name: /Sačuvane verzije/ }).click()
  const compare = dialog(b, 'Sačuvana verzija')
  await expect(compare.getByRole('region', { name: 'Vrijedi sada' })).toContainText('Kasnija verzija')
  await expect(compare.getByRole('region', { name: 'Sačuvana verzija' })).toContainText('Ranija verzija')
  await compare.getByRole('button', { name: 'Vrati sačuvanu' }).click()
  for (const page of [a, b]) await expect.poll(() => titles(page), ARRIVES).toEqual(['Ranija verzija'])
  await compare.getByRole('button', { name: 'Zadrži sadašnju' }).click()
  for (const page of [a, b]) await expect(card(page)).not.toContainText('Sačuvane verzije', ARRIVES)
})

test('pogrešan kod i ključ vide se na ekranu i ništa ne mijenjaju', async ({ browser }, info) => {
  test.setTimeout(60_000)
  const a = await device(browser, info)
  await seed(a, TASKS)
  const key = await enableFirst(a)
  const { rows } = await inspect(email)

  const b = await device(browser, info)
  await seed(b, { tasks: [{ id: 'v', title: 'Vlastita', category: 'Zabava' }] })
  await b.goto('#/postavke')
  await card(b).getByRole('button', { name: 'Uključi sinkronizaciju' }).click()
  await b.getByRole('button', { name: 'Spremi kopiju i nastavi' }).click()
  await b.getByLabel('E-mail').fill(email)
  await b.getByRole('button', { name: 'Pošalji kod' }).click()
  await b.getByLabel('Kod', { exact: true }).fill('000000')
  await b.getByRole('button', { name: 'Prijavi se' }).click()
  await expect(b.getByRole('alert')).toContainText('Kod nije ispravan')
  await b.getByRole('button', { name: 'Pošalji novi kod' }).click()
  await expect(b.getByRole('alert')).toBeHidden()
  await dialog(b, 'Upiši kod iz e-maila').getByLabel('Kod', { exact: true }).fill('123456')
  await b.getByRole('button', { name: 'Prijavi se' }).click()

  const field = dialog(b, 'Upiši ključ').getByLabel('Ili prepiši ključ')
  await field.fill(key.replace(/.$/, key.endsWith('7') ? '8' : '7'))
  await b.getByRole('button', { name: 'Preuzmi planer' }).click()
  await expect(b.getByRole('alert')).toContainText('pogreška u prepisivanju')
  await field.fill('0000-0000')
  const other = await b.evaluate(async () => {
    const path = '/planer-2027/src/sync/crypto.ts'
    const { keyToCode, newKey } = await import(/* @vite-ignore */ path)
    return keyToCode(newKey()) as Promise<string>
  })
  await field.fill(other)
  await b.getByRole('button', { name: 'Preuzmi planer' }).click()
  await expect(b.getByRole('alert')).toContainText('ne otvara tvoje podatke')
  expect(await titles(b)).toEqual(['Vlastita'])
  expect((await inspect(email)).rows).toBe(rows)

  // Uređaj s podacima prvo pita, a dosadašnje stanje ostaje spremljeno.
  await field.fill(key)
  await b.getByRole('button', { name: 'Preuzmi planer' }).click()
  await expect(dialog(b, 'Ovaj uređaj već ima podatke')).toContainText('U oblaku')
  expect(await titles(b)).toEqual(['Vlastita'])
  await b.getByRole('button', { name: 'Spremi i zamijeni' }).click()
  await expect(card(b)).toContainText('Sve je usklađeno')
  expect(await titles(b)).toEqual([TITLE])
  await expect(b.getByRole('button', { name: 'Vrati stanje prije uvoza' })).toBeVisible()
})

test('bez ključa se može krenuti ispočetka, a stari uređaj to vidi', async ({ browser }, info) => {
  test.setTimeout(60_000)
  const a = await device(browser, info)
  await seed(a, TASKS)
  await enableFirst(a)
  const b = await device(browser, info)
  await seed(b, { tasks: [{ id: 'v', title: 'Novi početak', category: 'Zabava' }] })
  await signIn(b)
  await b.getByRole('button', { name: 'Nemam ključ' }).click()
  await b.getByRole('button', { name: 'Obriši iz oblaka' }).click()
  await b.getByRole('button', { name: 'Potvrdi brisanje' }).click()
  await expect(dialog(b, 'Spremi ključ')).toBeVisible()
  expect((await inspect(email)).rows).toBe(0)
  await expect(card(a)).toContainText('Ključ je promijenjen na drugom uređaju', ARRIVES)
  expect(await titles(a)).toEqual([TITLE])
})

test('odustajanje ne ostavlja ništa, a uvoz kopije pita gdje vrijedi', async ({ browser }, info) => {
  test.setTimeout(60_000)
  const a = await device(browser, info)
  await seed(a, TASKS)
  await signIn(a)
  await dialog(a, 'Spremi ključ').getByRole('button', { name: 'Odustani' }).click()
  await expect(card(a)).toContainText('Isključena')
  await expect.poll(async () => (await a.evaluate(() => indexedDB.databases())).map((d) => d.name)).toEqual(['planer-2027'])
  expect((await inspect(email)).rows).toBe(0)

  const downloading = a.waitForEvent('download')
  await a.getByRole('button', { name: 'Spremi kopiju' }).click()
  const file = await (await downloading).path()
  await put(a, { tasks: Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, title: `Nova ${i}`, category: 'Zabava' })) })
  await a.goto('#/postavke')
  await enableFirst(a)
  const full = (await inspect(email)).rows

  await a.getByLabel('Datoteka s kopijom').setInputFiles(file)
  const restore = dialog(a, 'Vrati iz kopije')
  await restore.getByRole('button', { name: 'Zamijeni podatke' }).click()
  await expect(restore).toBeVisible()
  await restore.getByText('Na oba uređaja').click()
  await restore.getByRole('button', { name: 'Zamijeni podatke' }).click()
  await expect(a.getByText('Podaci su vraćeni iz kopije.')).toBeVisible()
  await expect.poll(async () => (await inspect(email)).pushes.at(-1), ARRIVES).toBeGreaterThanOrEqual(30)
  await expect(card(a)).toContainText('Sve je usklađeno')
  expect((await inspect(email)).rows).toBe(full)

  await a.getByLabel('Datoteka s kopijom').setInputFiles(file)
  await restore.getByText('Samo na ovom').click()
  await restore.getByRole('button', { name: 'Zamijeni podatke' }).click()
  await expect(card(a)).toContainText('Isključena')
  expect(await titles(a)).toEqual([TITLE])
})

test('mnogo brisanja čeka potvrdu', async ({ browser }, info) => {
  test.setTimeout(60_000)
  const a = await device(browser, info)
  await seed(a, { tasks: Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, title: `Obaveza ${i}`, category: 'Zabava' })) })
  await enableFirst(a)
  await a.evaluate(async () => {
    const path = '/planer-2027/src/data/db.ts'
    const { db } = await import(/* @vite-ignore */ path)
    await db.tasks.clear()
  })
  await expect(card(a)).toContainText('Na ovom uređaju nedostaje 30 zapisa', ARRIVES)
  await card(a).getByRole('button', { name: 'Vrati ih na ovaj uređaj' }).click()
  await expect(card(a)).toContainText('Sve je usklađeno', ARRIVES)
  expect(await titles(a)).toHaveLength(30)
})

test('isključena sinkronizacija ne šalje nijedan zahtjev', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await seed(page, TASKS)
  await page.goto('#/postavke')
  await expect(card(page)).toContainText('Isključena. Podaci su samo na ovom uređaju.')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  expect(requests.length).toBeGreaterThan(20)
  expect(requests.filter((url) => url.startsWith(process.env.E2E_CLOUD_URL!) || /dexie-cloud|sync\/session|jsqr/i.test(url))).toEqual([])
  expect((await page.evaluate(() => indexedDB.databases())).map((d) => d.name)).toEqual(['planer-2027'])
})

/** Sačuvane verzije izravno u bazi oblaka; kako nastaju provjerava test sa sukobom. */
const addConflicts = (page: Page) => page.evaluate(() => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('planer-sink')
  open.onsuccess = () => {
    const tx = open.result.transaction('conflicts', 'readwrite')
    const common = { at: Date.UTC(2027, 0, 14, 9), since: Date.now(), device: 'iPad' }
    tx.objectStore('conflicts').put({ id: 'a', table: 'tasks', key: ['t'], record: { id: 't', title: 'Kupiti kartu za vlak i rezervirati smještaj', note: 'Provjeriti polazak u 7:40', date: '2027-01-15', time: '09:00', categoryId: 'nema', createdAt: 1, updatedAt: 1 }, ...common })
    tx.objectStore('conflicts').put({ id: 'b', table: 'dayNotes', key: ['2027-01-14'], record: { date: '2027-01-14', text: 'Šetnja uz more.', updatedAt: 1 }, ...common, since: Date.now() + 1 })
    tx.oncomplete = () => { open.result.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  }
}), undefined)

/** Prolazi sve korake i na svakom zove `shoot`. */
async function tour(browser: Browser, info: TestInfo, page: Page, shoot: (page: Page, name: string, isDialog: boolean) => Promise<void>) {
  const step = async (target: Page, name: string, title?: string) => {
    if (title) await expect(dialog(target, title)).toBeVisible()
    else await expect(target.getByRole('dialog')).toBeHidden()
    await shoot(target, `sinkronizacija-${name}`, !!title)
  }
  await seed(page, TASKS)
  await page.goto('#/postavke')
  await card(page).scrollIntoViewIfNeeded()
  await step(page, 'iskljucena')
  await card(page).getByRole('button', { name: 'Uključi sinkronizaciju' }).click()
  await step(page, 'uvod', 'Uključi sinkronizaciju')
  await page.getByRole('button', { name: 'Spremi kopiju i nastavi' }).click()
  await step(page, 'email', 'Prijava')
  await page.getByLabel('E-mail').fill(email)
  await page.getByRole('button', { name: 'Pošalji kod' }).click()
  await dialog(page, 'Upiši kod iz e-maila').getByLabel('Kod', { exact: true }).fill('000000')
  await page.getByRole('button', { name: 'Prijavi se' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await step(page, 'krivi-kod', 'Upiši kod iz e-maila')
  await page.getByLabel('Kod', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Prijavi se' }).click()
  await step(page, 'kljuc', 'Spremi ključ')
  const key = (await page.getByLabel('Ključ', { exact: true }).locator('span').allTextContents()).join('-')
  await page.getByRole('button', { name: 'Ključ je spremljen' }).click()
  await page.getByLabel('Zadnja 4 znaka').fill('0000')
  await page.getByRole('button', { name: 'Uključi', exact: true }).click()
  await step(page, 'provjera', 'Provjeri ključ')
  await page.getByLabel('Zadnja 4 znaka').fill(key.slice(-4))
  await page.getByRole('button', { name: 'Uključi', exact: true }).click()
  await expect(card(page)).toContainText('Sve je usklađeno')
  await step(page, 'radi')
  await card(page).getByRole('button', { name: 'Prikaži ključ' }).click()
  await step(page, 'prikazi', 'Ključ')
  await page.keyboard.press('Escape')
  await card(page).getByRole('button', { name: 'Isključi' }).click()
  await step(page, 'iskljuci', 'Isključi sinkronizaciju')
  await page.keyboard.press('Escape')
  await addConflicts(page)
  await page.reload()
  await expect(card(page)).toContainText('Sačuvane verzije: 2')
  await expect(card(page)).toContainText('Sve je usklađeno')
  await step(page, 'sukob')
  await card(page).getByRole('button', { name: /Sačuvane verzije/ }).click()
  await expect(page.getByRole('region', { name: 'Vrijedi sada' })).toBeVisible()
  await step(page, 'usporedba', 'Sačuvana verzija')

  const other = await device(browser, info, page.viewportSize()!)
  await seed(other, { tasks: [{ id: 'v', title: 'Vlastita', category: 'Zabava' }] })
  await signIn(other)
  await other.getByLabel('Ili prepiši ključ').fill(key.replace(/.$/, key.endsWith('7') ? '8' : '7'))
  await other.getByRole('button', { name: 'Preuzmi planer' }).click()
  await expect(other.getByRole('alert')).toBeVisible()
  await step(other, 'krivi-kljuc', 'Upiši ključ')
  await other.getByRole('button', { name: 'Nemam ključ' }).click()
  await step(other, 'nemam-kljuc', 'Nemam ključ')
  await other.getByRole('button', { name: 'Natrag' }).click()
  await other.getByLabel('Ili prepiši ključ').fill(key)
  await other.getByRole('button', { name: 'Preuzmi planer' }).click()
  await step(other, 'pun', 'Ovaj uređaj već ima podatke')
}

test('izgled svih koraka', { tag: '@sve' }, async ({ browser }, info) => {
  test.setTimeout(90_000)
  await tour(browser, info, await device(browser, info), (page, name, isDialog) => look(page, info, name, { dialog: isDialog }))
})

for (const [size, width, height] of [['SE', 375, 667], ['položen', 852, 393]] as const) {
  test(`izgled svih koraka, iPhone ${size}`, async ({ browser }, info) => {
    test.setTimeout(90_000)
    await tour(browser, info, await device(browser, info, { width, height }), async (page, name) => {
      expect(await layoutProblems(page), name).toEqual({ small: [], overflow: 0 })
      await page.screenshot({ path: `test-results/snimke/iphone-${size}-${name}.png`, scale: 'css' })
    })
  })
}
