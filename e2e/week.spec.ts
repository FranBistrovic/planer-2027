import { expect, test, type Page } from '@playwright/test'
import { dayTitle, heading, NOW, put, read, seed } from './helpers'

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install({ time: NOW })
})
test.afterEach(() => expect(errors).toEqual([]))

const WEEK = '#/tjedan/2027-01-11'
const dialog = (page: Page) => page.getByRole('dialog')
const undo = (page: Page) => page.getByRole('status').getByRole('button', { name: 'Poništi' }).last().click()
const item = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^[^:]+: ${name}`) })
const column = (page: Page, date: string) => page.locator(`[data-column="${date}"]`)

/** Dugi pritisak, pa povlačenje za zadani broj stupaca i minuta. */
async function drag(page: Page, name: string, to: string, minutes: number, { hold = 600, drop = true } = {}) {
  const slab = item(page, name).locator('.week-slab')
  await slab.scrollIntoViewIfNeeded()
  const from = (await slab.boundingBox())!
  const target = (await column(page, to).boundingBox())!
  const [x, y] = [from.x + from.width / 2, from.y + 12]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.clock.runFor(hold)
  await page.mouse.move(target.x + target.width / 2, y + minutes, { steps: 4 })
  if (!drop) return
  await page.mouse.up()
  await page.clock.runFor(100)
}

test('stavke su na svom vremenu, a premještanje se može poništiti', async ({ page }) => {
  await seed(page, {
    events: [
      { category: 'Faks', title: 'Seminar', date: '2027-01-12', startTime: '09:00', endTime: '10:30' },
      { category: 'Posao', title: 'Sastanak', date: '2027-01-12', startTime: '10:00', endTime: '12:00' },
    ],
    tasks: [{ category: 'Faks', title: 'Prijava', date: '2027-01-13', time: '12:20' }],
  })
  await page.goto(WEEK)
  const day = (await column(page, '2027-01-12').boundingBox())!
  const [a, b] = await Promise.all(['Seminar', 'Sastanak'].map(async (name) => (await item(page, name).locator('.week-slab').boundingBox())!))
  expect(a.y - day.y).toBeCloseTo(121, 0)
  expect([a.height, b.height]).toEqual([88, 118])
  // Preklopljeni su jedan pokraj drugog i ostaju u svom stupcu.
  expect(a.x + a.width).toBeLessThanOrEqual(b.x)
  expect(b.x + b.width).toBeLessThanOrEqual(day.x + day.width)

  // Brzo povlačenje, kao kod pomicanja stranice, i dugi pritisak bez pomaka ne mijenjaju ništa.
  const before = await Promise.all([read(page, 'events'), read(page, 'tasks')])
  await drag(page, 'Seminar', '2027-01-14', 120, { hold: 200 })
  await drag(page, 'Prijava', '2027-01-13', 0)
  await expect(dialog(page)).toBeHidden()
  // Escape odustaje usred povlačenja.
  await drag(page, 'Seminar', '2027-01-14', 120, { drop: false })
  await expect(page.locator('.week-ghost')).toContainText('Čet 11:00–12:30')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.week-ghost')).toHaveCount(0)
  expect(await Promise.all([read(page, 'events'), read(page, 'tasks')])).toEqual(before)

  await drag(page, 'Seminar', '2027-01-14', 128)
  await expect(page.getByText('Premješteno: četvrtak, 14. siječnja u 11:15')).toBeVisible()
  await expect(dialog(page)).toBeHidden()
  expect(await read(page, 'events')).toMatchObject([{ date: '2027-01-14', startTime: '11:15', endTime: '12:45' }, { startTime: '10:00' }])
  await undo(page)
  await expect(item(page, 'Seminar')).toHaveAccessibleName(/09:00–10:30, Utorak/)

  await drag(page, 'Prijava', '2027-01-15', -60)
  await expect(item(page, 'Prijava')).toHaveAccessibleName('Faks: Prijava, 11:15, obaveza, Petak, 15. siječnja')
  await undo(page)
  await expect(item(page, 'Prijava')).toHaveAccessibleName(/12:20, obaveza, Srijeda/)
  expect((await read(page, 'tasks'))[0]).toMatchObject({ date: '2027-01-13', time: '12:20' })
})

test('niz: odustajanje, samo taj i cijeli niz', async ({ page }) => {
  const series = { id: 'niz', category: 'Trening', title: 'Pilates', date: '2027-01-05', startTime: '10:00', endTime: '11:00', recurrence: { freq: 'weekly' }, excludedDates: ['2027-01-26'] }
  await seed(page, { events: [series] })
  await page.goto(WEEK)
  await drag(page, 'Pilates', '2027-01-13', 30)
  await expect(dialog(page)).toContainText('ponavlja se tjedno. Novo vrijeme: srijeda, 13. siječnja u 10:30.')
  await expect(dialog(page)).toContainText('mogu se vratiti pojedinačno obrisani dani: 26. 1.')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  const { category, ...stored } = series
  expect(await read(page, 'events')).toMatchObject([stored])

  await drag(page, 'Pilates', '2027-01-13', 30)
  await dialog(page).getByRole('button', { name: 'Samo utorak, 12. siječnja' }).click()
  await expect(item(page, 'Pilates')).toHaveAccessibleName(/10:30–11:30, Srijeda, 13/)
  await page.getByRole('link', { name: 'Sljedeći tjedan' }).click()
  await expect(item(page, 'Pilates')).toHaveAccessibleName(/10:00–11:00, Utorak, 19/)
  await undo(page)
  await page.getByRole('link', { name: 'Prethodni tjedan' }).click()
  await expect(item(page, 'Pilates')).toHaveAccessibleName(/10:00–11:00, Utorak, 12/)

  await drag(page, 'Pilates', '2027-01-12', 60)
  await expect(dialog(page)).not.toContainText('obrisani dani')
  await dialog(page).getByRole('button', { name: 'Cijeli niz' }).click()
  await expect(page.getByText('Cijeli niz je premješten')).toBeVisible()
  expect(await read(page, 'events')).toMatchObject([{ date: '2027-01-05', startTime: '11:00', excludedDates: ['2027-01-26'] }])
})

test('dodir na prazno, na događaj, na obavezu i na dan', async ({ page }) => {
  await seed(page, { tasks: [{ category: 'Faks', title: 'Prijava', date: '2027-01-13', time: '12:00' }] })
  await page.goto(WEEK)
  await column(page, '2027-01-15').click({ position: { x: 30, y: 3 * 60 + 50 } })
  await expect(dialog(page).getByLabel('Datum', { exact: true })).toHaveValue('2027-01-15')
  await expect(dialog(page).getByLabel('Od', { exact: true })).toHaveValue('10:30')
  await expect(dialog(page).getByLabel(/^Do \(/)).toHaveValue('11:30')
  await dialog(page).getByLabel('Naslov').fill('Kava')
  await dialog(page).getByRole('button', { name: 'Spremi', exact: true }).click()
  await item(page, 'Kava').click()
  await expect(dialog(page).getByLabel('Naslov')).toHaveValue('Kava')
  await page.keyboard.press('Escape')
  await item(page, 'Prijava').click()
  await expect(dialog(page).getByRole('heading')).toHaveText('Obaveza')
  await page.keyboard.press('Escape')

  // Zaglavlje s danima ostaje vidljivo i pri dnu satnice.
  await page.evaluate(() => scrollTo(0, 400))
  const head = page.getByRole('link', { name: 'Otvori Petak, 15. siječnja' })
  await expect(head).toBeInViewport({ ratio: 1 })
  await head.click()
  await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')
})

test('crta sadašnjeg vremena, "+n" i pokazatelji na prijelazu godine', async ({ page }) => {
  await page.clock.setSystemTime(new Date('2027-01-01T13:20:00+01:00'))
  await page.goto('#/tjedan/2026-12-28')
  await expect(heading(page)).toHaveText('28. prosinca – 3. siječnja')
  await expect(page.getByText('2026./2027.')).toBeVisible()
  // Baza postoji tek kad se satnica učita.
  await expect(page.getByRole('region', { name: 'Satnica tjedna' })).toBeVisible()
  await put(page, {
    sleep: [{ date: '2026-12-31', bedTime: '23:00', wakeTime: '07:00' }, { date: '2027-01-01', bedTime: '02:00', wakeTime: '08:00' }],
    drinks: [{ date: '2026-12-28', ml: 1500 }],
    workouts: [{ date: '2026-12-29', type: 'Joga', durationMin: 40, intensity: 1 }],
    events: [{ category: 'Trening', title: 'Trčanje', date: '2026-12-30', startTime: '18:00' }],
    tasks: ['Prva', 'Druga', 'Treća', 'Četvrta', 'Peta'].map((title) => ({ category: 'Faks', title, date: '2026-12-30' })),
    medications: [{ id: 'a', name: 'Lijek A' }],
    medicationPlans: [{ medicationId: 'a', from: '2026-12-31', start: '2026-12-31', state: 'active', kind: 'scheduled', slots: [{ part: 'morning' }] }],
    medicationIntakes: [{ medicationId: 'a', date: '2026-12-31', part: 'morning' }],
  })
  const row = (name: string) => page.getByRole('group', { name, exact: true })
  const card = (name: string) => page.getByRole('region', { name, exact: true })
  await expect(card('Prosječan san')).toContainText('7 hiz 2 dana s unosom')
  await expect(card('Prosječna tekućina')).toContainText('1.500 mliz 1 dana s unosom')
  // Planirani trening se ne broji.
  await expect(card('Treninzi')).toContainText('1ukupno 40 min')
  await expect(row('Lijekovi')).toContainText('uzeto 1')
  await expect(row('Lijekovi')).toContainText('nije označeno 1')
  await expect(row('Lijekovi')).not.toContainText('%')
  await expect(page.getByRole('img', { name: 'Sada je 13:20' })).toBeVisible()
  await page.clock.runFor(5 * 60_000)
  await expect(page.getByRole('img', { name: 'Sada je 13:25' })).toBeVisible()

  await expect(item(page, 'Peta')).toHaveCount(0)
  await page.getByRole('button', { name: 'Prikaži još 3, Srijeda, 30. prosinca' }).click()
  await expect(item(page, 'Peta')).toBeVisible()
  await expect(page.getByText('Nova godina')).toBeVisible()
})

test('pregled raspoloženja otvara se iz Self carea i vodi na dan', async ({ page }) => {
  await seed(page, { moods: [{ date: '2027-01-12', score: 5 }, { date: '2026-12-31', score: 1 }] })
  await expect(page.getByRole('link', { name: 'Pregled mjeseca' })).toHaveCount(0)
  await page.goto('#/self-care/2027-01-12')
  await page.getByRole('link', { name: 'Pregled mjeseca' }).click()
  await expect(heading(page)).toHaveText('Raspoloženje')
  await expect(page.getByText('Dana s unosom: 1 u siječnju, 1 u prosincu 2026.')).toBeVisible()
  await expect(page.getByRole('row', { name: /^Odlično/ }).getByRole('cell')).toHaveText(['1', '0'])
  await page.getByRole('link', { name: 'Prethodni mjesec' }).click()
  await expect(page.getByRole('link', { name: 'Četvrtak, 31. prosinca: Loše' })).toBeVisible()
  await page.getByRole('link', { name: 'Natrag na Self care' }).click()
  await expect(page).toHaveURL(/self-care\/2027-01-12$/)

  await page.goto('#/raspolozenje/2027-02')
  await expect(page.getByText('U veljači još nema unosa.')).toBeVisible()
  await page.getByRole('button', { name: 'Danas' }).click()
  await page.getByRole('link', { name: 'Utorak, 12. siječnja: Odlično' }).click()
  await expect(dayTitle(page)).toHaveText('Utorak, 12. siječnja')
})

// Pravi dodir s pomicanjem stranice može poslati samo Chromium.
test('dodirom: pomicanje stranice ne premješta, a dugi pritisak premješta', { tag: '@oba' }, async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium')
  await seed(page, { events: [{ category: 'Faks', title: 'Seminar', date: '2027-01-12', startTime: '12:00', endTime: '14:00' }] })
  await page.goto(WEEK)
  const slab = item(page, 'Seminar').locator('.week-slab')
  await expect(slab).toBeVisible()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y! }] })
  async function swipe(dy: number, hold: number) {
    const box = (await slab.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + 40]
    await touch('touchStart', x, y)
    await page.clock.runFor(hold)
    for (let i = 1; i <= 8; i++) await touch('touchMove', x, y + (dy * i) / 8)
    await touch('touchEnd')
    await page.clock.runFor(100)
  }
  const stored = () => read(page, 'events')
  await swipe(-200, 50)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100)
  expect(await stored()).toMatchObject([{ date: '2027-01-12', startTime: '12:00' }])

  await page.evaluate(() => scrollTo(0, 0))
  // Zakašnjeli događaj pomicanja stranice inače bi prekinuo novi pritisak.
  await page.waitForTimeout(500)
  await swipe(-120, 600)
  await expect.poll(stored).toMatchObject([{ date: '2027-01-12', startTime: '10:00', endTime: '12:00' }])
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await expect(dialog(page)).toBeHidden()
})
