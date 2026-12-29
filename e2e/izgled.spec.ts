import { expect, test, type Page } from '@playwright/test'
import { dayTitle, goalDays, heading, layoutProblems, NOW, openDay, put, seed, TODAY, type Data } from './helpers'
import { ACCOUNT, FULL, PLACES, INSIDE_CALENDAR, look, SCREENS, STUDY } from './look'
import { textContrasts } from './pixels'
import { toDateStr } from '../src/domain/dates'

// Jedini testovi koji uz san idu na sve veličine i u oba preglednika.
const ALL = { tag: '@sve' }

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.clock.install({ time: NOW })
})
test.afterEach(() => expect(errors).toEqual([]))

const dialog = (page: Page) => page.getByRole('dialog')
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const closeDialog = async (page: Page) => {
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
}

const EMPTY = [...SCREENS, ...INSIDE_CALENDAR, ['Raspoloženje', '#/raspolozenje/2027-01', 'Raspoloženje']] as const
for (const [part, screens] of [EMPTY.slice(0, 4), EMPTY.slice(4, 8), EMPTY.slice(8)].entries()) {
  test(`prazni ekrani, ${part + 1}. dio`, ALL, async ({ page }, info) => {
    await page.goto('')
    await expect(page.getByText('Nemaš obaveza')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.fonts.check('16px Onest', 'čćđšž'))).toBe(true)
    for (const [colorScheme, base] of [['light', 'rgb(216, 202, 241)'], ['dark', 'rgb(26, 19, 44)']] as const) {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveCSS('background-color', base)
    }
    for (const [name, hash, title] of screens) {
      await page.goto(hash)
      await expect(heading(page)).toHaveText(title)
      // Sadržaj ovih ekrana dolazi iz baze nakon naslova.
      const content = { Tjedan: '.week-grid', Raspoloženje: '.mood-day', Knjižnica: '.empty-shelf', Želje: '.empty-wishes', Novac: '.money-purse' }[name as string]
      if (content) await expect(page.locator(content).first()).toBeVisible()
      await look(page, info, name)
    }
  })
}

for (const times of [[['07:50', 'jutro'], ['12:05', 'dan']], [['16:25', 'sumrak'], ['23:55', 'vecer']]]) {
  test(`puna Početna: ${times.map(([, name]) => name).join(' i ')}`, ALL, async ({ page }, info) => {
    await seed(page, FULL)
    for (const [time, name] of times) {
      await page.clock.setSystemTime(new Date(`2027-01-14T${time}:00+01:00`))
      await page.reload()
      await expect(page.getByText('1 od 8 gotovo, zaostalo: 2')).toBeVisible()
      await expect(region(page, 'Koraci')).toContainText('6.400')
      await expect(region(page, 'Lijekovi')).toContainText('uzeto u 08:10')
      await look(page, info, `Pocetna-${name}`, { fullPage: true })
    }
  })
}

test('dug san na Početnoj i popunjen Self care', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  // Najdulji tekst u prozorčiću ostaje čitljiv i u jednom retku.
  await page.getByLabel('Točno vrijeme buđenja').fill('10:05')
  await page.getByLabel('Točno vrijeme buđenja').blur()
  await expect(region(page, 'San')).toContainText('2 h 35 min više od cilja')
  expect((await region(page, 'San').getByText('10 h 35 min').boundingBox())!.height).toBeLessThan(45)
  await page.getByRole('link', { name: 'Self care' }).click()
  await expect(heading(page)).toHaveText('Self care')
  await expect(region(page, 'Koraci')).toContainText('6.400')
  await expect(region(page, 'San')).toContainText('10 h 35 min')
  await look(page, info, 'Self-care-popunjen', { fullPage: true })
})

test('Self care: stupci završavaju na istoj visini, s lijekovima i bez njih', ALL, async ({ page }, info) => {
  const parts = ['morning', 'noon', 'afternoon', 'evening']
  const names = ['Lijek A', 'Lijek B', 'Lijek s nešto duljim nazivom']
  const medications = (count: number, slots: string[]) => ({
    medications: names.slice(0, count).map((name, i) => ({ id: `m${i}`, name, note: 'uz obrok' })),
    medicationPlans: names.slice(0, count).map((_, i) => ({
      medicationId: `m${i}`, from: '2027-01-10', start: '2027-01-10', state: 'active', kind: 'scheduled', amount: '1 tableta',
      slots: slots.map((part) => ({ part, time: '08:00' })),
    })),
  })
  const { drinks, sleep, steps, moods } = FULL
  await seed(page, {})
  for (const [name, data] of [
    ['bez-lijekova', {}],
    ['jedan-lijek', { drinks, sleep, steps, ...medications(1, ['morning']) }],
    ['puno-lijekova', { moods, ...medications(3, parts) }],
  ] as const) {
    await page.goto('#/self-care/2027-01-14')
    await put(page, data)
    await expect(region(page, 'Lijekovi').getByRole('checkbox')).toHaveCount({ 'bez-lijekova': 0, 'jedan-lijek': 1, 'puno-lijekova': 12 }[name])
    await expect(region(page, 'Tekućina')).toBeVisible()
    // Sve u istom trenutku, da pomicanje pri učitavanju ne pomiješa mjere.
    const [meds, stepsBox, training, night, water] = await page.evaluate(() =>
      ['[aria-labelledby=lijekovi]', '[aria-labelledby=koraci]', '.care-pair > :last-child', '.window', '.water-card'].map((selector) => {
        const { left, top, right, bottom } = document.querySelector(selector)!.getBoundingClientRect()
        return { left, top, right, bottom }
      }))
    // Koraci i Treninzi odmah su ispod Lijekova, u njihovoj širini.
    expect(stepsBox.top - meds.bottom, name).toBeCloseTo(14, 0)
    expect(stepsBox.left, name).toBeCloseTo(meds.left, 0)
    expect(training.right, name).toBeCloseTo(meds.right, 0)
    expect(water.bottom, name).toBeCloseTo(info.project.name.includes('portrait') ? night.bottom : training.bottom, 0)
    await look(page, info, `Self-care-${name}`, { fullPage: true })
  }
})

/** Današnje obaveze u četiri kategorije. */
const tasksToday = (count: number): Data => ({
  tasks: Array.from({ length: count }, (_, i) => ({ category: ['Faks', 'Posao', 'Bookclub', 'Zabava'][i % 4], title: `Obaveza ${i + 1}`, date: '2027-01-14' })),
})

/** Mjere kartica Početne, sve u istom trenutku. */
const homeCards = (page: Page) => page.evaluate(() => {
  const box = (e: Element) => {
    const { left, top, right, bottom, height } = e.getBoundingClientRect()
    return { left, top, right, bottom, height }
  }
  const [tasks, steps, training, night, water, note] = ['[aria-labelledby=obaveze]', '.steps-card', '.training-card', '.window', '.water-card', '.note-card']
    .map((selector) => box(document.querySelector(selector)!))
  const [left, right] = ['.home-main', '.home-side'].map((column) => Math.max(...[...document.querySelectorAll(`${column} section`)].map((e) => box(e).bottom)))
  return { tasks, steps, training, night, water, note, left, right }
})

test('Početna: stupci završavaju na istoj visini, bez velikih praznina', ALL, async ({ page }, info) => {
  const { drinks, sleep, steps, medications, medicationPlans } = FULL
  await seed(page, {})
  // Koje kartice položeno prelaze desno.
  for (const [name, data, moved] of [
    ['bez-obaveza', {}, []],
    ['2-obaveze', tasksToday(2), []],
    ['8-obaveza-i-lijekovi', { ...tasksToday(8), drinks, sleep, steps, medications, medicationPlans }, ['note', 'training']],
  ] as const) {
    await put(page, data)
    await expect(page.locator('.home-main').getByRole('button', { name: /^Uredi: Obaveza/ })).toHaveCount({ 'bez-obaveza': 0, '2-obaveze': 2, '8-obaveza-i-lijekovi': 8 }[name])
    await expect(page.locator('.note-card')).toBeVisible()
    const c = await homeCards(page)
    if (info.project.name.includes('portrait')) {
      expect(c.steps.top, name).toBeCloseTo(c.training.top, 0)
      expect(c.night.top - c.steps.bottom, name).toBeCloseTo(14, 0)
      expect(c.water.bottom, name).toBeCloseTo(c.night.bottom, 0)
      expect(c.note.top - c.night.bottom, name).toBeCloseTo(14, 0)
    } else {
      expect(c.left, name).toBeCloseTo(c.right, 0)
      for (const card of ['note', 'training', 'steps'] as const) {
        expect(c[card].left >= c.night.left - 1, `${name}, ${card}`).toBe((moved as readonly string[]).includes(card))
      }
    }
    expect(c.note.height, name).toBeLessThan(200)
    expect(c.tasks.top, name).toBeLessThan(260)
    await look(page, info, `Pocetna-${name}`, { fullPage: true })
  }
})

test('Početna: raspored miruje tijekom upisa, a okretanje ne prekida unos', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await seed(page, tasksToday(15))
  const placed = () => page.evaluate(() => ['.note-card', '.training-card', '.steps-card'].map((c) => !!document.querySelector(`.home-side ${c}`)))
  await expect(page.locator('.note-card')).toBeVisible()
  const before = await placed()
  expect(before[0]).toBe(true)
  await page.getByRole('checkbox', { name: 'Gotovo: Obaveza 1', exact: true }).click()
  for (let i = 2; i <= 15; i++) await page.getByRole('checkbox', { name: `Gotovo: Obaveza ${i}`, exact: true }).click()
  await expect(page.getByText('15 od 15 gotovo')).toBeVisible()
  await page.getByRole('textbox', { name: 'Bilješka' }).fill('Redak bilješke. '.repeat(40))
  expect(await placed()).toEqual(before)

  // Uspravno otvoren dan rasporedi se tek pri okretanju, ali ne usred unosa.
  await page.setViewportSize({ width: 820, height: 1180 })
  await page.reload()
  await page.getByRole('button', { name: 'Dodaj trening' }).click()
  await dialog(page).getByLabel('Bilješka').fill('uz rijeku')
  await page.setViewportSize({ width: 1180, height: 820 })
  await expect(page.locator('.home-side')).toHaveCSS('width', '322px')
  await expect(dialog(page).getByLabel('Bilješka')).toHaveValue('uz rijeku')
})

test('san: tekst, gumb i vremena ne preklapaju se ni na jednoj širini', { tag: '@oba' }, async ({ page }) => {
  /** Parovi koji se dodiruju; ručke su na krajevima luka, gdje su najniže. */
  const overlaps = () => page.evaluate(() => {
    const all = [...document.querySelectorAll('.window-middle > *, .window-action > *, .window-time, .window-handle')]
      .map((e) => ({ handle: e.matches('.window-handle'), text: e.textContent || e.getAttribute('aria-label'), box: e.getBoundingClientRect(), middle: !!e.closest('.window-middle') }))
    return all.flatMap((a, i) => all.slice(i + 1).filter((b) => (
      // Okvir teksta širi je od samog teksta, pa se s ručkama ne uspoređuje.
      !(a.handle && b.middle) && !(b.handle && a.middle) &&
      a.box.left < b.box.right - .5 && b.box.left < a.box.right - .5 && a.box.top < b.box.bottom - .5 && b.box.top < a.box.bottom - .5
    )).map((b) => `${a.text} / ${b.text}`))
  })
  const sizes = [[744, 1133], [820, 1180], [1024, 1366], [1100, 1400], [1400, 1800], [2000, 2400], [1133, 744], [1180, 820], [1366, 1024], [1440, 900], [1920, 1080]]
  const check = async (state: string) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      expect(await overlaps(), `${state}, ${width}x${height}`).toEqual([])
    }
  }
  await seed(page, { sleep: [{ date: '2027-01-14', bedTime: '18:00', wakeTime: '14:00' }] })
  for (const screen of ['dan', 'self-care']) {
    await page.goto(`#/${screen}/2027-01-14`)
    await expect(region(page, 'San')).toContainText('20 h')
    await check(`${screen}, upisano`)
    await region(page, 'San').getByRole('button', { name: 'Obriši unos' }).click()
    await expect(region(page, 'San')).toContainText('Još nije upisano')
    await check(`${screen}, obrisano`)
    await region(page, 'San').getByRole('button', { name: 'Poništi brisanje' }).click()
    await expect(region(page, 'San')).toContainText('20 h')
    await expect(region(page, 'San')).toHaveAttribute('aria-busy', 'false')
  }
  await page.setViewportSize({ width: 1024, height: 1366 })
  await page.screenshot({ path: `test-results/snimke/${test.info().project.name}-san-1024-self-care.png`, scale: 'css', fullPage: true })
  await page.goto('#/dan/2027-01-14')
  await expect(region(page, 'San')).toContainText('20 h')
  await page.screenshot({ path: `test-results/snimke/${test.info().project.name}-san-1024-pocetna.png`, scale: 'css', fullPage: true })
})

/** Niz od 364 dana do jučer, uz dugo ime. */
const LONG_STREAK = {
  ...goalDays(Object.fromEntries(Array.from({ length: 364 }, (_, i) => [toDateStr(new Date(2026, 0, 15 + i, 12)), 1]))),
  settings: [{ ...ACCOUNT.settings[0], name: 'Duže Probno Ime' }],
}

test('niz dana: obris uz dugo ime, unutar kartice', ALL, async ({ page }, info) => {
  await seed(page, LONG_STREAK)
  await expect(page.locator('.hero-streak')).toHaveText('364 dana zaredom')
  await look(page, info, 'Niz-obris')
  // Oznaka nije šira od gumba za dan iznad nje.
  const [hero, controls, badge] = await page.evaluate(() => ['.hero', '.hero-side > :first-child', '.hero-streak'].map((selector) => {
    const { left, right, bottom } = document.querySelector(selector)!.getBoundingClientRect()
    return { left, right, bottom }
  }))
  expect([badge.left, badge.right]).toEqual([controls.left, controls.right])
  expect(badge.bottom).toBeLessThan(hero.bottom)
})

test('niz dana: puna vatrica na Početnoj i u Self careu', ALL, async ({ page }, info) => {
  await seed(page, { ...LONG_STREAK, steps: [{ date: '2027-01-14', count: 10_000 }] })
  await expect(page.locator('.hero-streak')).toHaveText('365 dana zaredom')
  await look(page, info, 'Niz-pun')
  await page.locator('.hero-streak').click()
  await expect(region(page, 'Voćnjak, siječanj 2027.')).toContainText('365 dana zaredom, najduži niz 365 dana')
  await look(page, info, 'Self-care-niz')
})

test('dijalozi i poruke na Početnoj', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  await page.getByRole('button', { name: 'Dodaj u Posao' }).click()
  await page.keyboard.type('Još jedna')
  await page.getByLabel('Vrijeme nove obaveze (neobavezno)').fill('18:00')
  await look(page, info, 'Dan-obaveze')
  await page.keyboard.press('Escape')

  for (const [button, name] of [
    [/^Uredi: Poslati raspored smjena/, 'dijalog-obaveza'],
    ['Dodaj obavezu', 'dijalog-nova-obaveza'],
  ] as const) {
    await page.getByRole('button', { name: button }).click()
    await expect(dialog(page)).toBeVisible()
    await look(page, info, name, { dialog: true })
    if (name === 'dijalog-nova-obaveza') {
      await dialog(page).getByLabel('Vrijeme (neobavezno)').fill('18:00')
      await dialog(page).getByLabel('Kategorija').selectOption('Nova kategorija…')
      await expect(page.getByRole('dialog', { name: 'Nova kategorija' })).toBeVisible()
      await look(page, info, 'dijalog-kategorija', { dialog: true })
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(1)
    }
    await closeDialog(page)
  }

  await page.getByRole('button', { name: /^Uredi: Poslati raspored smjena/ }).click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByText('Obaveza je obrisana')).toBeVisible()
  // Samo poruka: tekst koji ona prekriva ne može se mjeriti.
  await look(page, info, 'Dan-obrisano', { only: ['Obaveza je obrisana', 'Poništi'] })
})

test('dijalozi događaja i treninga na Početnoj', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  for (const [button, name] of [
    ['Dodaj trening', 'dijalog-trening'],
    [/^Uredi događaj: Statistika/, 'dijalog-događaj'],
    ['Odrađeno: Trčanje', 'dijalog-odrađeno'],
  ] as const) {
    await page.getByRole('button', { name: button }).click()
    await expect(dialog(page)).toBeVisible()
    await look(page, info, name, { dialog: true })
    if (name === 'dijalog-događaj') {
      await dialog(page).getByRole('button', { name: 'Obriši' }).click()
      await look(page, info, 'dijalog-brisanje-događaja', { dialog: true })
    }
    await closeDialog(page)
  }
})

test('dan samo s putovanjem i događajem', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  await openDay(page, '#/dan/2027-01-23', 'Subota, 23. siječnja')
  await expect(page.getByRole('link', { name: /^Putovanje: Skijanje/ })).toBeVisible()
  await look(page, info, 'Dan-putovanje', { fullPage: true })
})

test('popunjen Kalendar i Faks', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  const today = page.getByRole('main').getByRole('link', { name: /^Četvrtak, 14. siječnja, danas/ })
  await page.goto('#/mjesec/2027-01')
  await expect(today).toBeVisible()
  await look(page, info, 'Mjesec-popunjen')
  // Cijeli mjesec stane na ekran, uz svaku stavku stoji ikona, a višak je izbrojen.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
  expect(await page.locator('.month-item').evaluateAll((all) => all.every((e) => e.querySelector('svg')))).toBe(true)
  const { visible, more, clipped } = await today.evaluate((cell) => {
    const items = [...cell.querySelectorAll<HTMLElement>('[data-item], [data-more]')].filter((e) => !e.hidden)
    return {
      visible: items.filter((e) => 'item' in e.dataset).length,
      more: Number(cell.querySelector('[data-more]')!.textContent!.replace(/\D/g, '')),
      clipped: items.some((e) => e.getBoundingClientRect().bottom > cell.getBoundingClientRect().bottom),
    }
  })
  expect(visible).toBeGreaterThan(0)
  expect(visible + more).toBe(8)
  expect(clipped).toBe(false)

  await page.goto('#/godina/2027')
  await expect(today).toBeVisible()
  await look(page, info, 'Godina-popunjena')
  await page.goto('#/faks')
  await expect(page.getByRole('region', { name: 'Raspored' })).toContainText('Statistika, predavanje')
  await look(page, info, 'Faks-popunjen')
})

test('obrasci po vrsti i upozorenje za niz u Faksu', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  await page.goto('#/faks')
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click()
  for (const kind of ['Predavanje', 'Ispit', 'Obaveza']) {
    await dialog(page).getByRole('radio', { name: kind }).check()
    await look(page, info, `dijalog-vrsta-${kind}`, { dialog: true })
  }
  await closeDialog(page)
  await page.getByRole('button', { name: /^Uredi događaj: Statistika/ }).click()
  await dialog(page).getByRole('radio', { name: 'Obaveza' }).check()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog(page)).toContainText('Od cijelog niza ostaje samo jedna obaveza')
  await look(page, info, 'dijalog-niz-u-obavezu', { dialog: true })
})

test('pun Faks: raspored dana i prve obaveze bez pomicanja', ALL, async ({ page }, info) => {
  await seed(page, STUDY)
  await page.goto('#/faks')
  const rows = (name: string) => page.getByRole('region', { name, exact: true }).getByRole('listitem')
  await expect(rows('Raspored')).toHaveCount(5)
  await expect(rows('Obaveze')).toHaveCount(6)
  await expect(rows('Ispiti i rokovi')).toHaveCount(3)
  for (const row of [...await rows('Raspored').all(), ...await rows('Obaveze').all()]) await expect(row).toBeInViewport({ ratio: 1 })
  // Redovi su niži nego prije (55 px).
  expect(Math.max(...await rows('Raspored').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().height)))).toBeLessThan(50)
  await look(page, info, 'Faks-pun')
  await page.getByRole('button', { name: 'Subota, 16. siječnja, bez događaja' }).click()
  await expect(page.getByText('Nema predavanja ni drugih događaja.')).toBeVisible()
  await look(page, info, 'Faks-slobodan-dan')
  await page.getByRole('button', { name: 'Prikaži sve (12)' }).click()
  await page.getByRole('button', { name: 'Prikaži sve (5)' }).click()
  await page.getByRole('button', { name: /^Gotovo/ }).click()
  await expect(rows('Obaveze')).toHaveCount(12)
  await expect(rows('Ispiti i rokovi')).toHaveCount(5)
  await look(page, info, 'Faks-otvoren', { fullPage: true })
})

test('popunjen Tjedan i pregled raspoloženja', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  await page.goto('#/tjedan/2027-01-11')
  await expect(page.getByRole('button', { name: /^Posao: Sastanak tima, 10:00–11:30/ })).toBeVisible()
  await look(page, info, 'Tjedan-popunjen', { fullPage: true })
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  // Samo sažetak: ono što je pod ljepljivim zaglavljem ne može se mjeriti.
  await look(page, info, 'Tjedan-dno', { only: ['Prosječan san', '7 h 55 min', 'Prosječna tekućina', '1.700 ml', 'Treninzi', 'ukupno 90 min', 'Dnevni cilj'] })

  await page.goto('#/raspolozenje/2027-01')
  await expect(page.getByText('Dana s unosom: 8 u siječnju, 5 u prosincu 2026.')).toBeVisible()
  await look(page, info, 'Raspolozenje-popunjeno', { fullPage: true })
})

test('popunjena Knjižnica, knjiga i dijalozi', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  await page.goto('#/knjiznica')
  const photo = page.locator('.cover-photo').first()
  await expect(photo).toBeVisible()
  await expect(page.getByText('Pročitano u 2027.: 3 knjige')).toBeVisible()
  await look(page, info, 'Knjiznica-popunjena')
  await page.getByRole('button', { name: 'Po ocjeni' }).click()
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await look(page, info, 'Knjiznica-dno')

  await page.getByRole('button', { name: 'Stranice: Zločin i kazna', exact: true }).click()
  await look(page, info, 'dijalog-stranice', { dialog: true })
  await closeDialog(page)
  await page.getByRole('button', { name: 'Dodaj knjigu' }).click()
  await dialog(page).getByText('Već pročitano').click()
  await look(page, info, 'dijalog-knjiga', { dialog: true })
  await closeDialog(page)

  await page.goto('#/knjiznica/k1')
  await expect(heading(page)).toHaveText('Zločin i kazna')
  await look(page, info, 'Knjiga-citam')
  await page.getByRole('button', { name: /^Ispravi unos: Jučer/ }).click()
  await look(page, info, 'dijalog-unos', { dialog: true })
  await closeDialog(page)
  await page.goto('#/knjiznica/k4')
  await expect(photo).toBeVisible()
  await look(page, info, 'Knjiga-procitana')
  await page.getByRole('button', { name: 'Uredi' }).click()
  await look(page, info, 'dijalog-knjiga-slika', { dialog: true })
})

test('popunjeno Kino i detalji', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  await page.goto('#/kino')
  const photo = page.locator('.poster-photo').first()
  await expect(photo).toBeVisible()
  await expect(page.getByText('Pogledano u 2027.: 5')).toBeVisible()
  await look(page, info, 'Kino-popunjeno')
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await look(page, info, 'Kino-dno')
  await page.goto('#/kino/g1')
  await expect(photo).toBeVisible()
  await look(page, info, 'Gledanje-film')
  await page.goto('#/kino/g2')
  await expect(heading(page)).toHaveText('Kvart iza pruge')
  await look(page, info, 'Gledanje-serija')
})

test('Kino: dijalozi', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  await page.goto('#/kino')
  await page.getByRole('button', { name: 'Dodaj film ili seriju' }).click()
  // Za brz unos dovoljan je naslov, pa je „Spremi“ vidljiv i bez pomicanja obrasca.
  await expect(dialog(page).getByRole('button', { name: 'Spremi' })).toBeInViewport({ ratio: 1 })
  await look(page, info, 'dijalog-gledanje', { dialog: true })
  await dialog(page).evaluate((e) => { e.scrollTop = e.scrollHeight })
  const bottom = await dialog(page).evaluate((e) => {
    const [picker, bar] = [...e.querySelectorAll('button')].filter((b) => /Odaberi sliku|Spremi/.test(b.textContent!)).map((b) => b.getBoundingClientRect())
    return bar.top - picker.bottom
  })
  expect(bottom).toBeGreaterThan(8)
  await look(page, info, 'dijalog-gledanje-dno', { dialog: true })
  await dialog(page).getByText('Serija', { exact: true }).click()
  await dialog(page).getByLabel('Naslov').fill('kvart iza pruge')
  await dialog(page).getByLabel('Sezona').fill('4')
  await look(page, info, 'dijalog-gledanje-postojeca', { dialog: true })
  await closeDialog(page)
  await page.goto('#/kino/g2')
  await page.getByRole('button', { name: /^Uredi: 2\. sezona/ }).click()
  await look(page, info, 'dijalog-sezona', { dialog: true })
})

test('popunjene Želje i pojedina želja', ALL, async ({ page }, info) => {
  test.setTimeout(60_000)
  await seed(page, FULL)
  await page.goto('#/zelje')
  const photo = page.locator('.wish-photo').first()
  await expect(photo).toBeVisible()
  await look(page, info, 'Zelje-popunjene')
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await look(page, info, 'Zelje-dno')
  await page.getByRole('button', { name: 'Dodaj stvar' }).click()
  await look(page, info, 'dijalog-želja', { dialog: true })
  await closeDialog(page)
  await region(page, 'Dogovori').getByRole('button', { name: /^Ispunjeno ?\d/ }).click()
  await look(page, info, 'Zelje-dogovori', { fullPage: true })
  await page.getByRole('button', { name: /^Uredi dogovor: Večera/ }).click()
  await look(page, info, 'dijalog-dogovor', { dialog: true })
  await closeDialog(page)

  for (const [id, title, name] of [['z4', 'Fjordovi u Norveškoj', 'slika'], ['z8', 'Gradski bicikl', 'uspravna'], ['z2', 'Skijanje s ekipom', 'uplacena'], ['z1', 'Vikend u Beču', 'ostvarena']]) {
    await page.goto(`#/zelje/${id}`)
    await expect(heading(page)).toHaveText(title)
    await look(page, info, `Zelja-${name}`)
  }
})

test('Želje: dijalozi i ploča samo sa stvarima', ALL, async ({ page }, info) => {
  await seed(page, FULL)
  const photo = page.locator('.wish-photo').first()
  await page.goto('#/zelje/z1')
  await expect(heading(page)).toHaveText('Vikend u Beču')
  await page.getByRole('button', { name: 'Uredi', exact: true }).click()
  await look(page, info, 'dijalog-želja-ostvarena', { dialog: true })
  await closeDialog(page)
  await page.getByRole('button', { name: 'Uredi uplatu' }).click()
  await dialog(page).getByLabel('Odlazak (neobavezno)').fill('2027-01-01')
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog(page).getByRole('alert')).toBeVisible()
  await look(page, info, 'dijalog-uplaćeno', { dialog: true })
  await closeDialog(page)
  await page.goto('#/zelje/z4')
  await expect(photo).toBeVisible()
  await page.getByRole('button', { name: 'Uredi', exact: true }).click()
  await look(page, info, 'dijalog-želja-slika', { dialog: true })
  await closeDialog(page)

  await page.goto('#/zelje')
  await page.evaluate(() => new Promise<void>((resolve) => {
    const open = indexedDB.open('planer-2027')
    open.onsuccess = () => {
      const tx = open.result.transaction('wishes', 'readwrite')
      for (const id of ['z1', 'z2', 'z3', 'z4', 'z10']) tx.objectStore('wishes').delete(id)
      tx.oncomplete = () => { open.result.close(); resolve() }
    }
  }))
  await page.reload()
  await expect(region(page, 'Putovanja').getByRole('button')).toBeVisible()
  await look(page, info, 'Zelje-jedan-dio')
})

test('popunjen Novac i dijalozi', ALL, async ({ page }, info) => {
  test.setTimeout(90_000)
  await seed(page, { ...FULL, ...PLACES })
  await page.goto('#/novac')
  await expect(region(page, 'Unosi').getByRole('button').first()).toBeVisible()
  await expect(region(page, 'Stanje')).toContainText('Ukupno 1.311,56 €')
  await expect(page.locator('.money-year .chart-bar')).toHaveCount(1)
  await look(page, info, 'Novac-popunjen', { fullPage: true })
  await region(page, 'Stanje').getByRole('button', { name: /^Račun/ }).click()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog(page).getByRole('alert')).toBeVisible()
  await look(page, info, 'dijalog-stanje-računa', { dialog: true })
  await closeDialog(page)
  await page.getByRole('button', { name: 'Dodaj trošak' }).click()
  await dialog(page).getByRole('radio', { name: 'Izlasci' }).check()
  await look(page, info, 'dijalog-trošak', { dialog: true })
  await closeDialog(page)
  await page.getByRole('button', { name: 'Premjesti novac' }).click()
  await look(page, info, 'dijalog-premjesti', { dialog: true })
  await closeDialog(page)
  await page.getByRole('button', { name: 'Kategorije' }).click()
  await look(page, info, 'dijalog-kategorije-novca', { dialog: true })
  await dialog(page).getByRole('button', { name: 'Uredi kategoriju: Hrana' }).click()
  await look(page, info, 'dijalog-kategorija-novca', { dialog: true })
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await expect(dialog(page)).toContainText('Zamjenska kategorija')
  await look(page, info, 'dijalog-zamjena', { dialog: true })
  await closeDialog(page)
  await page.getByRole('button', { name: 'Prethodna godina' }).click()
  await page.getByRole('button', { name: 'Prihodi', exact: true }).click()
  await page.goto('#/novac/2026-12')
  await expect(region(page, 'Pregled mjeseca')).toContainText('više nego što je primljeno')
  await expect(page.locator('.money-year .chart-bar.is-picked')).toHaveCount(1)
  await look(page, info, 'Novac-minus', { fullPage: true })
  await page.goto('#/novac/2027-02')
  await expect(page.getByText('Mjesec još nema unosa')).toBeVisible()
  await look(page, info, 'Novac-prazan-mjesec', { fullPage: true })
  // Najveći iznosi ostaju u jednom retku i unutar kartice.
  await put(page, { moneyEntries: [{ id: 'v', kind: 'expense', category: 'Stan i računi', amountCents: 1_000_000_000, date: '2027-02-01' }] })
  await expect(region(page, 'Pregled mjeseca')).toContainText('−10.000.000,00 €')
  expect(await page.locator('.money dd').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))).toEqual([])
  // Najmanji iznosi uz najveći i dalje imaju vidljiv stupac, a tekst grafa ne izlazi iz kartice.
  expect(await page.locator('.money-year .chart-bar').evaluateAll((all) => Math.min(...all.map((e) => (e as SVGGraphicsElement).getBBox().height)))).toBeGreaterThanOrEqual(3)
  expect(await page.locator('.chart text').evaluateAll((all) => all.filter((e) => {
    const [text, card] = [e.getBoundingClientRect(), e.closest('.chart')!.getBoundingClientRect()]
    return text.left < card.left - 1 || text.right > card.right + 1
  }).map((e) => e.textContent))).toEqual([])
  await look(page, info, 'Novac-najveći', { fullPage: true })
})

test('Novac: dugovi i njihovi dijalozi', ALL, async ({ page }, info) => {
  test.setTimeout(60_000)
  await seed(page, { ...FULL, ...PLACES })
  await page.goto('#/novac?dug=d1')
  await expect(dialog(page)).toHaveAccessibleName('Dugujem: Petra')
  await look(page, info, 'dijalog-dug', { dialog: true })
  await dialog(page).getByRole('button', { name: 'Vraćeno', exact: true }).click()
  await dialog(page).getByRole('radio', { name: 'Da, kao trošak' }).check()
  await look(page, info, 'dijalog-povrat', { dialog: true })
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await dialog(page).getByRole('button', { name: 'Uredi' }).click()
  await look(page, info, 'dijalog-dug-uredi', { dialog: true })
  await closeDialog(page)
  await region(page, 'Dugovi').getByRole('button', { name: /^Vraćeno/ }).click()
  await region(page, 'Dugovi').scrollIntoViewIfNeeded()
  await look(page, info, 'Novac-dugovi', { fullPage: true })
})

test('ručna tema i smanjena prozirnost: čitljivo i bez zamućenja', { tag: '@oba' }, async ({ page }, info) => {
  for (const theme of ['svijetla', 'tamna']) {
    // Uređaj je u suprotnoj temi.
    await page.emulateMedia({ colorScheme: theme === 'tamna' ? 'light' : 'dark' })
    await seed(page, { ...FULL, settings: [{ id: 'settings', theme, reduceTransparency: true, firstUsedAt: NOW.getTime() }] })
    for (const [name, hash, ready] of [['Početna', TODAY, 'main li'], ['Self care', '#/self-care/2027-01-14', '.meadow-touch'], ['Postavke', '#/postavke', 'main li']]) {
      await page.goto(hash)
      await expect(page.locator(ready).first()).toBeAttached()
      await expect(page.locator('html')).toHaveAttribute('data-solid')
      expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5)), `${name}, ${theme}`).toEqual([])
      expect(await page.evaluate(() => [...document.querySelectorAll('.glass')].filter((e) => {
        const s = getComputedStyle(e)
        return (s.backdropFilter || s.getPropertyValue('-webkit-backdrop-filter') || 'none') !== 'none'
      }).length)).toBe(0)
      await page.screenshot({ path: `test-results/snimke/${info.project.name}-smanjena-${theme}-${name}.png`, scale: 'css' })
    }
  }
})

test('Postavke: lijekovi i kopija', ALL, async ({ page }, info) => {
  // Bez dijeljenja, kao na laptopu.
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  // Prvo korištenje je davno, pa se vidi i podsjetnik na kopiju.
  await seed(page, { ...FULL, ...ACCOUNT })
  await page.goto('#/postavke')
  const edit = page.getByRole('button', { name: 'Uredi lijek: Lijek A' })
  await expect(edit).toBeVisible()
  await expect(region(page, 'Kategorije')).toContainText('Faks')
  await expect(region(page, 'Sigurnosna kopija')).toContainText('Prošlo je 30 ili više dana')
  await look(page, info, 'Postavke-lijekovi', { fullPage: true })
  await page.getByRole('button', { name: 'Uredi kategoriju: Faks' }).click()
  await look(page, info, 'dijalog-kategorija', { dialog: true })
  await closeDialog(page)
  await page.getByRole('button', { name: 'Uredi kategoriju: Posao' }).click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await expect(dialog(page)).toContainText('Broj obaveza i događaja')
  await look(page, info, 'dijalog-zamjena', { dialog: true })
  await closeDialog(page)
  await edit.click()
  await dialog(page).getByRole('radio', { name: 'Odabrani dani' }).check()
  await look(page, info, 'dijalog-lijek', { dialog: true })
  await closeDialog(page)

  const card = region(page, 'Sigurnosna kopija')
  const started = page.waitForEvent('download')
  await card.getByRole('button', { name: 'Spremi kopiju', exact: true }).click()
  const file = await (await started).path()
  await expect(card).toContainText('Kopija je spremljena.')
  await card.getByLabel('Datoteka s kopijom').setInputFiles(file)
  await dialog(page).getByRole('button', { name: 'Zamijeni podatke' }).click()
  await expect(card.getByRole('button', { name: 'Vrati stanje prije uvoza' })).toBeVisible()
  await card.scrollIntoViewIfNeeded()
  await look(page, info, 'kopija')
  await card.getByLabel('Datoteka s kopijom').setInputFiles(file)
  await expect(dialog(page)).toContainText('pritom se briše')
  await look(page, info, 'dijalog-uvoz', { dialog: true })
})

test('traka tjedna: ime iznad broja, danas i odabrani dan', ALL, async ({ page }) => {
  await openDay(page, '#/dan/2027-01-12', 'Utorak, 12. siječnja')
  const week = page.getByRole('group', { name: 'Dani u tjednu' })
  const days = await week.getByRole('link').evaluateAll((links) => links.map((link) => {
    const box = link.getBoundingClientRect()
    const [name, number] = [...link.children].map((e) => e.getBoundingClientRect())
    const off = (r: DOMRect) => Math.abs(r.x + r.width / 2 - box.x - box.width / 2)
    return { stacked: name.bottom <= number.top, centered: off(name) < 1 && off(number) < 1, touch: Math.min(box.width, box.height) >= 44 }
  }))
  expect(days).toEqual(Array(7).fill({ stacked: true, centered: true, touch: true }))
  expect((await week.boundingBox())!.height).toBeLessThanOrEqual(64)

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const looks = await Promise.all(['Utorak', 'danas', 'Petak'].map((name) => week.getByRole('link', { name }).evaluate((e) => {
      const { backgroundColor, boxShadow } = getComputedStyle(e)
      return `${backgroundColor} ${boxShadow}`
    })))
    expect(new Set(looks).size, colorScheme).toBe(3)
    expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5)), colorScheme).toEqual([])
  }
  // Dodir uz sam rub polja, izvan teksta.
  await week.getByRole('link', { name: 'Petak' }).click({ position: { x: 4, y: 27 } })
  await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')
})

test('livada voćnjaka: sredina, pun, godina i najmanji iPad', ALL, async ({ page }, info) => {
  const card = page.getByRole('region', { name: /^Voćnjak/ })
  const spots = page.getByRole('group', { name: 'Livada voćnjaka' }).locator('a')
  const january = (count: number, goals: (i: number) => number) =>
    goalDays(Object.fromEntries(Array.from({ length: count }, (_, i) => [`2027-01-${String(i + 1).padStart(2, '0')}`, goals(i)])))
  await page.clock.setSystemTime(new Date('2027-01-31T10:00:00+01:00'))
  await page.goto('#/self-care/2027-01-14')
  await expect(card).toBeVisible()
  await put(page, january(16, (i) => i % 4))
  await expect(spots).toHaveCount(13)
  await look(page, info, 'livada-sredina')
  await put(page, january(31, () => 3))
  await expect(card).toContainText('31 stablo')
  await look(page, info, 'livada-pun')
  const picture = (await page.locator('.meadow-picture').boundingBox())!
  expect(picture.height).toBeLessThanOrEqual(320)
  // Svako od 31 stabla može se zasebno dodirnuti u sredini svoje površine.
  expect(await spots.evaluateAll((all) => all.filter((a) => {
    const box = a.querySelector('.meadow-touch')!.getBoundingClientRect()
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('a') !== a
  }).map((a) => a.getAttribute('aria-label')))).toEqual([])
  // Vrh krošnje je izvan dodirne površine, a ipak otvara svoje stablo (10. 1. je u prednjem redu).
  const front = (await spots.and(page.locator('[aria-label^="Nedjelja, 10. siječnja"]')).locator('.meadow-touch').boundingBox())!
  await page.mouse.click(front.x + front.width / 2, front.y - 6)
  await expect(page).toHaveURL(/#\/dan\/2027-01-10$/)
  await page.goBack()
  await page.getByRole('button', { name: 'Godina' }).click()
  await expect(card.locator('.meadow-month')).toHaveCount(12)
  await look(page, info, 'livada-godina')
  await page.setViewportSize({ width: 744, height: 1133 })
  await page.getByRole('button', { name: 'Mjesec', exact: true }).click()
  await expect(spots).toHaveCount(31)
  await look(page, info, 'livada-mini')
  // Najmanje slike: iPad mini u oba smjera, i u Safariju s trakom adrese.
  for (const [width, height] of [[744, 1133], [1133, 744], [1133, 660]]) {
    await page.setViewportSize({ width, height })
    const touch = await spots.locator('.meadow-touch').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width))
    expect(Math.min(...touch), `${width}x${height}`).toBeGreaterThanOrEqual(44)
  }
})

for (const name of [undefined, 'Aleksandra', 'Duže Probno Ime']) {
  test(`sunce i mjesec ne prelaze preko pozdrava ni gumba, ${name ?? 'bez imena'}`, async ({ page }) => {
    await page.goto('')
    await expect(page.getByText('Nemaš obaveza')).toBeVisible()
    await put(page, { settings: [{ ...ACCOUNT.settings[0], name }] })
    for (const date of ['2027-06-21', '2027-12-21']) {
      await page.clock.setSystemTime(new Date(`${date}T00:00`))
      await page.goto('')
      await page.reload()
      await expect(heading(page)).toHaveText(name ? `Dobra večer, ${name}` : 'Dobra večer')
      for (const [width, height] of [[820, 1180], [1180, 820], [744, 1133], [1440, 900]]) {
        await page.setViewportSize({ width, height })
        for (let minutes = 0; minutes < 24 * 60; minutes += 40) {
          await page.clock.setSystemTime(new Date(new Date(`${date}T00:00`).getTime() + minutes * 60_000))
          // Isti događaj kao pri povratku u aplikaciju.
          const gap = await page.evaluate(async () => {
            document.dispatchEvent(new Event('visibilitychange'))
            // React iscrta prije sljedeće poruke, a sat stranice stoji.
            await new Promise((resolve) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = resolve; port2.postMessage(0) })
            const orb = document.querySelector<SVGElement>('.hero-orb')!
            const { x, y, width: size } = orb.getBoundingClientRect()
            const radius = orb.dataset.body === 'sun' ? 15 : 11
            const boxes = [...document.querySelectorAll('.hero a, .hero button:not(.sky-button)')].map((e) => e.getBoundingClientRect())
            for (const e of document.querySelectorAll('.hero h1, .hero p')) {
              const range = document.createRange()
              range.selectNodeContents(e)
              // Bez praznog ruba retka iznad i ispod slova.
              boxes.push(...[...range.getClientRects()].map((r) => new DOMRect(r.x, r.y + r.height * .18, r.width, r.height * .7)))
            }
            return Math.min(...boxes.map((r) => Math.hypot(
              Math.max(r.left - x - size / 2, 0, x + size / 2 - r.right), Math.max(r.top - y - size / 2, 0, y + size / 2 - r.bottom),
            ))) - radius
          })
          expect(gap, `${name} ${date} ${width} ${minutes / 60} h`).toBeGreaterThan(2)
        }
        expect((await page.locator('.hero').boundingBox())!.height, `${name} ${width}`).toBeLessThanOrEqual(name === undefined ? 136 : 152)
      }
    }
  })
}

// Veličine zadaje sam test, pa je dovoljan jedan projekt po pregledniku.
test('iPad i iPad mini: traka i prve obaveze bez pomicanja, bez prelijevanja', { tag: '@oba' }, async ({ page }, info) => {
  // Četrnaest ekrana na četiri veličine traje oko pola minute.
  test.setTimeout(90_000)
  const sizes = [[820, 1180], [1180, 820], [744, 1133], [1133, 744]]
  await page.goto('#/postavke')
  await page.getByRole('textbox', { name: 'Ime za pozdrav' }).fill('Duže Probno Ime')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Ime je spremljeno')).toBeVisible()
  await seed(page, { tasks: [{ category: 'Faks', title: 'Prva obaveza', date: '2027-01-14' }, { category: 'Posao', title: 'Druga obaveza', date: '2027-01-14' }] })
  await expect(heading(page)).toHaveText('Dobar dan, Duže Probno Ime')
  const links = page.getByRole('navigation').getByRole('link')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(links).toHaveCount(9)
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 })
    for (const title of ['Prva obaveza', 'Druga obaveza']) {
      await expect(page.getByRole('button', { name: `Uredi: ${title}` })).toBeInViewport({ ratio: 1 })
    }
    expect(await layoutProblems(page), `${width}x${height}`).toEqual({ small: [], overflow: 0 })
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${width}-Pocetna.png`, scale: 'css' })
  }

  await put(page, { ...FULL, ...PLACES })
  for (const [name, hash, ready] of [
    ['Početna', TODAY, 'main li'], ['Self care', '#/self-care/2027-01-14', '.meadow-touch'],
    ['Mjesec', '#/mjesec/2027-08', '.month-item'], ['Godina', '#/godina/2027', '.year-day'],
    ['Tjedan', '#/tjedan/2027-01-11', '.week-block'], ['Raspoloženje', '#/raspolozenje/2027-01', '.mood-face'], ['Faks', '#/faks', 'main li'],
    ['Knjižnica', '#/knjiznica', '.shelf'], ['Knjiga', '#/knjiznica/k4', '.quote'],
    ['Kino', '#/kino', '.poster-photo'], ['Gledanje', '#/kino/g2', '.watched-page'],
    ['Želje', '#/zelje', '.wish-photo'], ['Želja', '#/zelje/z4', '.wish-photo'], ['Novac', '#/novac', '.money-entries button'],
  ]) {
    await page.goto(hash)
    await expect(page.locator(ready).first()).toBeAttached()
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      expect(await layoutProblems(page), `${name} ${width}x${height}`).toEqual({ small: [], overflow: 0 })
      if (width === 744 || height === 744) {
        await page.screenshot({ path: `test-results/snimke/${info.project.name}-mini-${width}-${name}.png`, scale: 'css' })
      }
    }
  }
})
