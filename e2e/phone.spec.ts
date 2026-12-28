import { expect, test, type Page } from '@playwright/test'
import { goalDays, heading, layoutProblems, NOW, seed } from './helpers'
import { ACCOUNT, FULL, INSIDE_CALENDAR, look, SCREENS } from './look'

/** iPhone: tri uspravne veličine i jedna položena. Ostale veličine ovdje ne vrijede. */
const SIZES = { SE: [375, 667], srednji: [393, 852], veliki: [430, 932], položen: [852, 393] } as const
test.use({ hasTouch: true, isMobile: false })

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.clock.install({ time: NOW })
  await page.setViewportSize({ width: 375, height: 667 })
})
test.afterEach(() => expect(errors).toEqual([]))

const nav = (page: Page) => page.getByRole('navigation', { name: 'Glavna navigacija' })
const dialog = (page: Page) => page.getByRole('dialog')

/** Tekst izvan zaslona ili odrezan bez trotočke. */
const cutTexts = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('dialog[open]') ?? document
  return [...root.querySelectorAll<HTMLElement>('*')].filter((e) => e.checkVisibility() && !e.closest('svg, .sr-only') &&
    [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).filter((e) => {
    const range = document.createRange()
    range.selectNodeContents(e)
    const { left, right } = range.getBoundingClientRect()
    const style = getComputedStyle(e)
    return right > innerWidth + 1 || left < -1 || (style.overflowX !== 'visible' && style.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 1)
  }).map((e) => e.textContent!.slice(0, 40))
})

const OTHERS = [['Više', '#/vise', 'Više'], ['Raspoloženje', '#/raspolozenje/2027-01', 'Raspoloženje'], ['Drugi dan', '#/dan/2027-01-20', '20. siječnja']] as const
const DETAILS = [['Knjiga', '#/knjiznica/k4', 'Starac i more'], ['Film', '#/kino/g1', 'Svjetionik broj sedam'], ['Želja', '#/zelje/z4', 'Fjordovi u Norveškoj']] as const

for (const [size, [width, height]] of Object.entries(SIZES)) {
  for (const full of [true, false]) {
    test(`iPhone ${size}, ${full ? 'puni' : 'prazni'} ekrani`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height })
      await seed(page, full ? { ...FULL, ...ACCOUNT } : {})
      for (const [name, hash, title] of [...SCREENS, ...INSIDE_CALENDAR, ...OTHERS, ...(full ? DETAILS : [])]) {
        await page.goto(hash)
        await expect(name === 'Drugi dan' ? page.locator('main header time') : heading(page).first()).toContainText(title)
        await expect(nav(page).getByRole('link')).toHaveText(['Početna', 'Kalendar', 'Faks', 'Self care', /^Više/])
        // Sadržaj dolazi iz baze nakon naslova.
        await expect(page.locator('main').locator('section, .glass, .glass-still').first()).toBeVisible()
        for (const colorScheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme })
          const where = `${name}, ${colorScheme}`
          expect(await layoutProblems(page), where).toEqual({ small: [], overflow: 0 })
          expect(await cutTexts(page), where).toEqual([])
          await page.screenshot({ path: `test-results/snimke/iphone-${size}-${full ? 'puno' : 'prazno'}-${colorScheme}-${name}.png`, scale: 'css' })
        }
      }
    })
  }
}

test('iPhone: kontrast i paleta', async ({ page }, info) => {
  test.setTimeout(90_000)
  await seed(page, FULL)
  // Bez donje trake: tekst pod njom ne može se mjeriti.
  await page.addStyleTag({ content: '.bottom-bar { position: static !important }' })
  for (const [name, hash, only] of [
    ['Mjesec', '#/mjesec/2027-01', undefined], ['Tjedan', '#/tjedan/2027-01-11', undefined], ['Više', '#/vise', undefined],
  ] as const) {
    await page.goto(hash)
    await expect(page.locator('.day-item, .mark-row svg').or(page.getByText('Čitam, polica i citati')).first()).toBeVisible()
    await look(page, info, `iphone-${name}`, { fullPage: true, only })
  }
})

test('donja traka i Više vode na sve ekrane', async ({ page }) => {
  await seed(page, {})
  for (const [name, title] of [['Kalendar', 'Siječanj 2027.'], ['Faks', 'Faks'], ['Self care', 'Self care']] as const) {
    await nav(page).getByRole('link', { name }).click()
    await expect(heading(page)).toHaveText(title)
    await expect(nav(page).getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
  }
  for (const name of ['Knjižnica', 'Kino', 'Želje', 'Novac', 'Postavke']) {
    await nav(page).getByRole('link', { name: /^Više/ }).click()
    await page.getByRole('region', { name: 'Ostali ekrani' }).getByRole('link', { name: new RegExp(`^${name}`) }).click()
    await expect(heading(page)).toHaveText(name)
    await expect(nav(page).getByRole('link', { name: /^Više/ })).toHaveAttribute('aria-current', 'page')
  }
  // Na iPadu "Više" ne postoji.
  await page.goto('#/vise')
  await page.setViewportSize({ width: 820, height: 1180 })
  await expect(page.locator('main header time')).toHaveText('Četvrtak, 14. siječnja')
  await expect(nav(page).getByRole('link')).toHaveCount(9)
})

test('novi ekran počinje od vrha, a Godina pokazuje tekući mjesec iznad trake', async ({ page }) => {
  await page.clock.setSystemTime(new Date('2027-07-14T10:00:00+02:00'))
  await page.goto('#/godina/2027')
  const july = page.locator('#m-2027-07, #m-07, #m-7').first()
  await expect(july).toBeInViewport({ ratio: 1 })
  const [month, bar] = [(await july.boundingBox())!, (await nav(page).boundingBox())!]
  expect(month.y).toBeGreaterThanOrEqual(0)
  expect(month.y + month.height).toBeLessThanOrEqual(bar.y)
  await nav(page).getByRole('link', { name: /^Više/ }).click()
  await expect(heading(page)).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('Mjesec: dodir na dan otvara njegove događaje ispod', async ({ page }) => {
  await seed(page, FULL)
  await page.goto('#/mjesec/2027-01')
  const day = page.getByRole('region', { name: 'Četvrtak, 14. siječnja' })
  await expect(day.getByRole('button', { name: /Statistika, predavanje/ })).toBeVisible()
  await page.getByRole('button', { name: /^Srijeda, 20. siječnja/ }).click()
  const picked = page.getByRole('region', { name: 'Srijeda, 20. siječnja' })
  await picked.getByRole('button', { name: /Zubar/ }).click()
  await expect(dialog(page).getByLabel('Naslov')).toHaveValue('Zubar')
  await dialog(page).getByRole('button', { name: 'Zatvori' }).click()
  await expect(dialog(page)).toBeHidden()
  await picked.getByRole('button', { name: 'Dodaj događaj na ovaj dan' }).click()
  await dialog(page).getByLabel('Naslov').fill('Novo na dvadeseti')
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(picked.getByRole('button', { name: /Novo na dvadeseti/ })).toBeVisible()
  // "Danas" vraća i odabrani dan.
  await page.getByRole('button', { name: 'Danas', exact: true }).click()
  await expect(day).toBeVisible()
})

test('Tjedan: jedan dan sa satnicom, a traka bira dan i ostaje pri vrhu', async ({ page }) => {
  await seed(page, FULL)
  await page.goto('#/tjedan/2027-01-11')
  const strip = page.getByRole('group', { name: 'Dan u satnici' })
  await expect(strip.getByRole('button', { pressed: true })).toHaveAccessibleName(/^Četvrtak, 14. siječnja, danas/)
  await strip.getByRole('button', { name: /^Srijeda, 13/ }).click()
  await expect(page.getByRole('button', { name: /Inventura u knjižari/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Statistika, predavanje/ })).toHaveCount(0)
  await page.evaluate(() => scrollTo(0, 500))
  await expect.poll(async () => (await strip.boundingBox())!.y).toBeLessThan(2)
  await strip.getByRole('button', { name: /^Petak, 15/ }).click()
  // Dodir na prazno mjesto u satnici otvara novi događaj tog dana.
  await page.locator('[data-column="2027-01-15"]').click({ position: { x: 200, y: 500 } })
  await expect(dialog(page).getByLabel('Datum')).toHaveValue('2027-01-15')
})

test('obrazac preko cijelog zaslona, a tipkovnica ne prekriva polje ni Spremi', async ({ page }) => {
  // Safari smanji samo visualViewport; ovdje se glumi jer testni preglednik nema tipkovnicu.
  await page.addInitScript(() => {
    const real = window.visualViewport!
    const fake = Object.assign(new EventTarget(), { offsetTop: 0, scale: 1, keyboard: 0 })
    Object.defineProperty(fake, 'height', { get: () => real.height - fake.keyboard })
    Object.defineProperty(window, 'visualViewport', { value: fake })
  })
  await seed(page, {})
  await page.getByRole('button', { name: 'Dodaj događaj' }).click()
  await expect(dialog(page)).toBeVisible()
  expect(await dialog(page).boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 667 })
  const note = dialog(page).getByLabel('Bilješka')
  await note.focus()
  await page.evaluate(() => {
    const view = window.visualViewport as unknown as EventTarget & { keyboard: number }
    view.keyboard = 260
    view.dispatchEvent(new Event('resize'))
  })
  await expect.poll(async () => (await dialog(page).boundingBox())!.height).toBe(407)
  const field = (await note.boundingBox())!
  const save = (await dialog(page).getByRole('button', { name: 'Spremi' }).boundingBox())!
  expect(field.y).toBeGreaterThan(50)
  expect(field.y + field.height).toBeLessThanOrEqual(save.y)
  expect(save.y + save.height).toBeLessThanOrEqual(407)
  await page.evaluate(() => {
    const view = window.visualViewport as unknown as EventTarget & { keyboard: number }
    view.keyboard = 0
    view.dispatchEvent(new Event('resize'))
  })
  await expect.poll(async () => (await dialog(page).boundingBox())!.height).toBe(667)
})

test('pozdrav: sunce, mjesec, vatrica i gumbi bez preklapanja', async ({ page }) => {
  test.setTimeout(60_000)
  await seed(page, { ...goalDays({ '2027-01-12': 1, '2027-01-13': 1 }), settings: [{ ...ACCOUNT.settings[0], name: 'Duže Probno Ime' }] })
  for (const [width, height] of Object.values(SIZES)) {
    await page.setViewportSize({ width, height })
    for (const time of ['00:30', '04:30', '07:20', '08:30', '13:12', '16:30', '17:30', '23:30']) {
      await page.clock.setSystemTime(new Date(`2027-01-14T${time}:00+01:00`))
      await page.reload()
      await expect(page.locator('.hero-streak')).toContainText('2 dana zaredom')
      expect(await page.evaluate(() => {
        const text = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }
        const hero = document.querySelector('.hero')!.getBoundingClientRect()
        const orb = document.querySelector('.hero-orb')!.getBoundingClientRect()
        const [x, y] = [orb.x + orb.width / 2, orb.y + orb.height / 2]
        const boxes = [...[...document.querySelectorAll('.hero h1, .hero p')].map(text), ...[...document.querySelectorAll('.hero-side a, .hero-side button')].map((e) => e.getBoundingClientRect())]
        return {
          orb: boxes.filter((b) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)) < 16).length,
          outside: boxes.filter((b) => b.left < hero.left || b.right > hero.right || b.bottom > hero.bottom).length,
          crossed: boxes.some((a, i) => boxes.some((b, k) => k > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3)),
        }
      }), `${width}x${height}, ${time}`).toEqual({ orb: 0, outside: 0, crossed: false })
    }
  }
})
