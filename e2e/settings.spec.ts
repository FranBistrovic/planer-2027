import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { goalDays, group, NOW, openDay, put, read, seed, TODAY } from './helpers'

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog')
const DARK = 'rgb(26, 19, 44)'
const LIGHT = 'rgb(216, 202, 241)'
const base = (page: Page) => page.locator('html')
const DAY = 86_400_000

test.beforeEach(async ({ page }) => { await page.clock.install({ time: NOW }) })

test('ciljevi: vrijede od danas, a naraslo stablo ostaje', async ({ page }) => {
  await seed(page, goalDays({ '2027-01-13': 3 }))
  await page.goto('#/postavke')
  const goals = region(page, 'Dnevni ciljevi')
  await expect(goals.getByLabel('San')).toHaveValue('480')
  await goals.getByLabel('San').selectOption('7 h 30 min')
  await goals.getByLabel('Tekućina (ml)').fill('0')
  await goals.getByRole('button', { name: 'Spremi' }).click()
  expect(await read(page, 'goals')).toHaveLength(1)
  await goals.getByLabel('Tekućina (ml)').fill('2500')
  await goals.getByLabel('Koraci').fill('12000')
  await goals.getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByText('Ciljevi su spremljeni')).toBeVisible()
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await expect(region(page, 'Tekućina')).toContainText('/ 2.500 ml')
  await openDay(page, '#/dan/2027-01-13', 'Srijeda, 13. siječnja')
  await expect(region(page, 'Tekućina')).toContainText('2.000 / 2.000 ml')

  await put(page, { drinks: [{ id: 'danas', date: '2027-01-14', ml: 2500 }], steps: [{ date: '2027-01-14', count: 12_000 }], sleep: [{ date: '2027-01-14', bedTime: '23:00', wakeTime: '07:00' }] })
  await page.goto('#/postavke')
  await goals.getByLabel('Koraci').fill('15000')
  await goals.getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByText('Današnje stablo ostaje, a novi ciljevi vrijede od sutra')).toBeVisible()
  await expect(goals).toContainText('Ovi ciljevi vrijede od sutra')
  await expect(goals.getByLabel('Koraci')).toHaveValue('15000')
  expect((await read(page, 'goals')).map((g) => [g.from, g.stepGoal])).toEqual([['0001-01-01', 10_000], ['2027-01-14', 12_000], ['2027-01-15', 15_000]])
})

test('tema i prozirnost ostaju nakon otvaranja i nakon uvoza kopije', { tag: '@oba' }, async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  await page.goto('#/postavke')
  const look = region(page, 'Izgled')
  await expect(look.getByRole('radio', { name: 'Sustav' })).toBeChecked()
  const blurred = () => page.locator('nav').evaluate((e) => {
    const s = getComputedStyle(e)
    return (s.backdropFilter || s.getPropertyValue('-webkit-backdrop-filter')) !== 'none'
  })
  expect(await blurred()).toBe(true)
  const bars = () => page.locator('meta[name=theme-color]').evaluateAll((all) => all.map((m) => (m as HTMLMetaElement).content))
  const original = await bars()

  await look.getByRole('radio', { name: 'Tamna' }).check()
  await look.getByRole('radio', { name: 'Smanjena' }).check()
  await expect(base(page)).toHaveCSS('background-color', DARK)
  expect(await bars()).toEqual([original[1], original[1]])
  await expect.poll(blurred).toBe(false)
  await page.reload({ waitUntil: 'commit' })
  await expect(base(page)).toHaveAttribute('data-theme', 'dark')
  await expect(look.getByRole('radio', { name: 'Tamna' })).toBeChecked()
  await expect(look.getByRole('radio', { name: 'Smanjena' })).toBeChecked()
  expect(await blurred()).toBe(false)

  const card = region(page, 'Sigurnosna kopija')
  const started = page.waitForEvent('download')
  await card.getByRole('button', { name: 'Spremi kopiju', exact: true }).click()
  const json = await readFile(await (await started).path())

  await page.emulateMedia({ colorScheme: 'dark' })
  await look.getByRole('radio', { name: 'Svijetla' }).check()
  await expect(base(page)).toHaveCSS('background-color', LIGHT)
  await look.getByRole('radio', { name: 'Sustav' }).check()
  await look.getByRole('radio', { name: 'Puna' }).check()
  await expect(base(page)).toHaveCSS('background-color', DARK)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(base(page)).toHaveCSS('background-color', LIGHT)
  expect(await bars()).toEqual(original)
  await expect.poll(blurred).toBe(true)

  await card.getByLabel('Datoteka s kopijom').setInputFiles({ name: 'k.json', mimeType: 'application/json', buffer: json })
  await dialog(page).getByRole('button', { name: 'Zamijeni podatke' }).click()
  await expect(base(page)).toHaveCSS('background-color', DARK)
  await expect.poll(blurred).toBe(false)
  await page.reload()
  await expect(look.getByRole('radio', { name: 'Tamna' })).toBeChecked()
  await expect(base(page)).toHaveCSS('background-color', DARK)
})

test('kategorije: uređivanje, brisanje uz zamjensku i zaštićene', async ({ page }) => {
  await seed(page, {
    tasks: [{ category: 'Posao', title: 'Obaveza', date: '2027-01-14' }],
    events: [{ category: 'Posao', title: 'Događaj', date: '2027-01-14' }],
  })
  await page.goto('#/postavke')
  const list = region(page, 'Kategorije')
  const edit = (name: string) => list.getByRole('button', { name: `Uredi kategoriju: ${name}` })
  const remove = dialog(page).getByRole('button', { name: 'Obriši' })

  for (const name of ['Faks', 'Trening']) {
    await edit(name).click()
    await expect(dialog(page)).toContainText('ne može obrisati')
    await expect(remove).toHaveCount(0)
    await page.keyboard.press('Escape')
  }
  await edit('Zabava').click()
  await dialog(page).getByLabel('Naziv').fill('Izlasci')
  await dialog(page).getByRole('radio', { name: 'Srce' }).check()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(edit('Izlasci')).toBeVisible()

  // Prazna se briše odmah, a "Poništi" je vraća.
  await edit('Bookclub').click()
  await remove.click()
  await expect(edit('Bookclub')).toHaveCount(0)
  await page.getByRole('button', { name: 'Poništi' }).click()
  await expect(edit('Bookclub')).toBeVisible()

  await edit('Posao').click()
  await remove.click()
  await expect(dialog(page)).toContainText('Broj obaveza i događaja: 2.')
  await dialog(page).getByRole('button', { name: 'Premjesti i obriši' }).click()
  await expect(dialog(page).getByRole('alert')).toHaveText('Odaberi zamjensku kategoriju.')
  await dialog(page).getByRole('radio', { name: 'Izlasci' }).check()
  await dialog(page).getByRole('button', { name: 'Premjesti i obriši' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(edit('Posao')).toHaveCount(0)
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await expect(group(page, 'Izlasci').getByRole('button', { name: 'Uredi: Obaveza' })).toBeVisible()
  await expect(group(page, 'Izlasci')).toContainText('Događaj')
})

test('podsjetnik na kopiju javlja se nakon 30 dana i nestaje nakon spremanja', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  const settings = (days: number) => ({ settings: [{ id: 'settings', theme: 'sustav', reduceTransparency: false, firstUsedAt: NOW.getTime() - days * DAY }] })
  const link = page.getByRole('navigation').getByRole('link', { name: /^Postavke/ })
  await seed(page, settings(29))
  await expect(link).toHaveAccessibleName('Postavke')
  await put(page, settings(30))
  await expect(link).toHaveAccessibleName(/vrijeme je za sigurnosnu kopiju/)
  await link.click()
  const card = region(page, 'Sigurnosna kopija')
  await expect(card).toContainText('Prošlo je 30 ili više dana')
  await card.getByRole('button', { name: 'Spremi kopiju', exact: true }).click()
  await expect(card).toContainText('Kopija je spremljena.')
  await expect(card).not.toContainText('Prošlo je')
  await expect(link).toHaveAccessibleName('Postavke')
})
