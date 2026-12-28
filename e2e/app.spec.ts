import { expect, test } from '@playwright/test'
import { PNG } from 'pngjs'
import { addTask, dayTitle, heading, NOW } from './helpers'
import { INSIDE_CALENDAR, SCREENS } from './look'

let errors: string[]

test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.clock.install({ time: NOW })
})

test.afterEach(() => expect(errors).toEqual([]))

test('otvara današnji dan, a navigacija vodi na svih osam ekrana i ističe aktivni', async ({ page }) => {
  await page.goto('')
  await expect(page).toHaveURL(/#\/dan\/2027-01-14$/)
  await expect(dayTitle(page)).toHaveText('Četvrtak, 14. siječnja')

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

test('strelice, traka tjedna i "Danas" rade preko ruba godine', async ({ page }) => {
  await page.goto('#/dan/2027-01-01')
  await page.getByRole('link', { name: 'Prethodni dan' }).click()
  await expect(dayTitle(page)).toHaveText('Četvrtak, 31. prosinca')
  await expect(page.getByText('2026.', { exact: true })).toBeVisible()
  const week = page.getByRole('group', { name: 'Dani u tjednu' })
  await expect(week.getByRole('link')).toHaveText(['pon28', 'uto29', 'sri30', 'čet31', 'pet1', 'sub2', 'ned3'])
  await week.getByRole('link', { name: 'Petak, 1. siječnja' }).click()
  await expect(page).toHaveURL(/#\/dan\/2027-01-01$/)
  await expect(week.locator('[aria-current=date]')).toHaveText('pet1')
  await page.getByRole('button', { name: 'Danas' }).click()
  await expect(dayTitle(page)).toHaveText('Četvrtak, 14. siječnja')
  await expect(week.getByRole('link', { name: 'Četvrtak, 14. siječnja, danas' })).toHaveAttribute('aria-current', 'date')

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

test('poslije ponoći svi ekrani prelaze na novi dan, a drugi dani ostaju', async ({ page }) => {
  await page.goto('')
  await addTask(page, 'Faks', 'Za danas')
  await page.clock.fastForward('14:01:00')
  await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')

  await page.goto('#/faks')
  await expect(page.getByRole('button', { name: 'Uredi: Za danas, Čet, 14. 1., zaostalo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Petak, 15. siječnja, danas, bez događaja' })).toHaveAttribute('aria-pressed', 'true')
  await page.clock.fastForward('24:00:00')
  await expect(page.getByText('Subota, 16. siječnja')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Subota, 16. siječnja, danas, bez događaja' })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('#/mjesec/2027-01')
  await expect(page.locator('.month-day[aria-current=date] .day-number')).toHaveText('16')

  await page.goto('#/dan/2027-01-10')
  await expect(dayTitle(page)).toHaveText('Nedjelja, 10. siječnja')
  await page.clock.fastForward('24:00:00')
  await expect(dayTitle(page)).toHaveText('Nedjelja, 10. siječnja')
})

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
