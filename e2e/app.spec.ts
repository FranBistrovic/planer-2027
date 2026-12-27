import { expect, test } from '@playwright/test'
import { PNG } from 'pngjs'
import { dayTitle, heading } from './helpers'
import { nonPurplePixels, orchardBoxes, textContrasts } from './pixels'

const NOW = new Date('2027-01-14T10:00:00+01:00')
const SCREENS = [
  ['Početna', '#/dan/2027-01-14', 'Dobar dan'],
  ['Kalendar', '#/mjesec/2027-01', 'Siječanj 2027.'],
  ['Faks', '#/faks', 'Faks'],
  ['Self care', '#/self-care/2027-01-14', 'Self care'],
  ['Knjižnica', '#/knjiznica', 'Knjižnica'],
  ['Želje', '#/zelje', 'Želje'],
  ['Novac', '#/novac', 'Novac'],
  ['Postavke', '#/postavke', 'Postavke'],
] as const
/** Ekrani koji u traci pripadaju Kalendaru. */
const INSIDE_CALENDAR = [
  ['Tjedan', '#/tjedan/2027-01-11', '11. – 17. siječnja'],
  ['Godina', '#/godina/2027', '2027.'],
] as const

let errors: string[]

test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.clock.install({ time: NOW })
})

test.afterEach(() => expect(errors).toEqual([]))

test('otvara današnji dan s početnim kategorijama', async ({ page }) => {
  await page.goto('')
  await expect(page).toHaveURL(/#\/dan\/2027-01-14$/)
  await expect(dayTitle(page)).toHaveText('Četvrtak, 14. siječnja')
  for (const name of ['Faks', 'Posao', 'Bookclub', 'Zabava', 'Trening', 'Rođendan', 'Liječnik']) {
    await expect(page.getByRole('button', { name: `Dodaj u ${name}` }).locator('svg')).toHaveCount(2)
  }
})

test('navigacija vodi na svih osam ekrana i ističe aktivni', async ({ page }) => {
  await page.goto('')
  const nav = page.getByRole('navigation', { name: 'Glavna navigacija' })
  await expect(nav.getByRole('link')).toHaveText(SCREENS.map(([name]) => name))
  for (const [name, hash, title] of SCREENS) {
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${hash}$`))
    await expect(heading(page)).toHaveText(title)
    await expect(nav.locator('[aria-current=page]')).toHaveText(name)
    await expect(nav).toBeInViewport({ ratio: 1 })
  }
  for (const [, hash, title] of INSIDE_CALENDAR) {
    await page.goto(hash)
    await expect(heading(page)).toHaveText(title)
    await expect(nav.locator('[aria-current=page]')).toHaveText('Kalendar')
  }
})

test('strelice i "Danas" rade preko ruba godine', async ({ page }) => {
  await page.goto('#/dan/2027-01-01')
  await page.getByRole('link', { name: 'Prethodni dan' }).click()
  await expect(dayTitle(page)).toHaveText('Četvrtak, 31. prosinca')
  await expect(page.getByText('2026.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Danas' }).click()
  await expect(dayTitle(page)).toHaveText('Četvrtak, 14. siječnja')

  await page.goto('#/tjedan/2027-01-04')
  await page.getByRole('link', { name: 'Prethodni tjedan' }).click()
  await expect(page).toHaveURL(/#\/tjedan\/2026-12-28$/)
  await expect(heading(page)).toHaveText('28. prosinca – 3. siječnja')

  await page.goto('#/mjesec/2027-12')
  await page.getByRole('link', { name: 'Sljedeći mjesec' }).click()
  await expect(heading(page)).toHaveText('Siječanj 2028.')

  await page.goto('#/godina/2027')
  await page.getByRole('link', { name: 'Sljedeća godina' }).click()
  await expect(heading(page)).toHaveText('2028.')
})

test('neispravne adrese vode na važeći ekran', async ({ page }) => {
  for (const [bad, good] of [
    ['#/dan/2027-02-30', '#/dan/2027-01-14'],
    ['#/tjedan/2027-01-01', '#/tjedan/2026-12-28'],
    ['#/mjesec/2027-13', '#/mjesec/2027-01'],
    ['#/godina/abc', '#/godina/2027'],
    ['#/self-care/2027-02-30', '#/self-care/2027-01-14'],
    ['#/nepostojeće', '#/dan/2027-01-14'],
  ]) {
    await page.goto(bad)
    await expect(page).toHaveURL(new RegExp(`${good}$`))
  }
})

test('poslije ponoći prikazani "danas" prelazi na novi dan, a drugi dani ostaju', async ({ page }) => {
  await page.goto('')
  await expect(dayTitle(page)).toHaveText('Četvrtak, 14. siječnja')
  await page.clock.fastForward('14:01:00')
  await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')

  await page.goto('#/dan/2027-01-10')
  await expect(dayTitle(page)).toHaveText('Nedjelja, 10. siječnja')
  await page.clock.fastForward('24:00:00')
  await expect(dayTitle(page)).toHaveText('Nedjelja, 10. siječnja')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`izgled prati uređaj: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('')
    await expect(page.getByRole('button', { name: /^Dodaj u / })).toHaveCount(7)
    await page.evaluate(() => document.fonts.ready)
    const base = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    expect(base).toBe(colorScheme === 'light' ? 'rgb(237, 230, 248)' : 'rgb(26, 19, 44)')
    expect(await page.evaluate(() => document.fonts.check('16px Onest', 'čćđšž'))).toBe(true)

    for (const [name, hash, title] of [...SCREENS, ...INSIDE_CALENDAR]) {
      await page.goto(hash)
      await expect(heading(page)).toHaveText(title)
      const texts = await textContrasts(page)
      expect(texts.length).toBeGreaterThan(7)
      expect(texts.filter((t) => !(t.worst >= 4.5)), name).toEqual([])
      const path = `test-results/snimke/${info.project.name}-${colorScheme}-${name}.png`
      expect(nonPurplePixels(await page.screenshot({ path, scale: 'css' }), await orchardBoxes(page)), name).toEqual([])
      const { small, overflow, blurred } = await page.evaluate(() => ({
        small: [...document.querySelectorAll('a, button')]
          .map((e) => [e.textContent, e.getBoundingClientRect()] as const)
          .filter(([, r]) => r.width < 44 || r.height < 44)
          .map(([t]) => t),
        overflow: document.documentElement.scrollWidth - innerWidth,
        blurred: [...document.querySelectorAll('*')].filter((e) => {
          const s = getComputedStyle(e)
          return (s.backdropFilter || s.getPropertyValue('-webkit-backdrop-filter') || 'none') !== 'none'
        }).length,
      }))
      expect(small, name).toEqual([])
      expect(overflow, name).toBeLessThanOrEqual(0)
      expect(blurred, name).toBeGreaterThan(0)
      expect(blurred, name).toBeLessThanOrEqual(4)
    }
  })
}

test('PWA: manifest i ikone', async ({ page, request }) => {
  await page.goto('')
  const href = await page.locator('link[rel=manifest]').getAttribute('href')
  expect(href).toBe('/planer-2027/manifest.webmanifest')
  const manifest = await (await request.get(href!)).json()
  expect(manifest).toMatchObject({ lang: 'hr', display: 'standalone', start_url: '/planer-2027/', scope: '/planer-2027/' })
  const touchIcon = await page.locator('link[rel=apple-touch-icon]').getAttribute('href')
  const icons: [src: string, size: number][] = [
    [touchIcon!, 180],
    ...manifest.icons.map((i: { src: string; sizes: string }) => [`/planer-2027/${i.src}`, parseInt(i.sizes)]),
  ]
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
  for (const [icon, size] of icons) {
    // Stari nazivi ostali bi u predmemoriji sa starom slikom.
    expect(icon).toContain('/calendar-')
    const response = await request.get(icon)
    expect(response.headers()['content-type'], icon).toBe('image/png')
    const png = PNG.sync.read(await response.body())
    expect([png.width, png.height], icon).toEqual([size, size])
    // iPad sam zaobljuje kutove, pa slika mora biti neprozirna do ruba.
    expect(png.data.every((value, i) => i % 4 !== 3 || value === 255), icon).toBe(true)
  }
  const favicon = await page.locator('link[rel=icon]').getAttribute('href')
  expect(favicon).toBe('/planer-2027/calendar.svg')
  expect((await request.get(favicon!)).headers()['content-type']).toContain('image/svg+xml')
})

test('osnovne komponente: kvačica i dijalog', async ({ page }) => {
  await page.goto(`${process.env.E2E_DEV_URL}e2e/components.html`)
  const check = page.getByRole('checkbox', { name: 'Gotovo' })
  await check.click()
  await expect(check).toBeChecked()
  await check.press('Space')
  await expect(check).not.toBeChecked()
  const box = (await check.boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)

  const dialog = page.getByRole('dialog', { name: 'Naslov dijaloga' })
  await page.getByRole('button', { name: 'Otvori' }).click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Otvori' }).click()
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog).toBeHidden()
})
