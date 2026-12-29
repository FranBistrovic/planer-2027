import { expect, test, type Page } from '@playwright/test'
import { goalDays, NOW, openDay, put, read, seed, TODAY } from './helpers'
import { ACCOUNT, look } from './look'
import { FAKE, seal, WORD } from '../tests/seal'

// Zapis se zamjenjuje izmišljenim, a to se kroz service worker ne može.
test.use({ serviceWorkers: 'block' })

const HINT = 'Mjesec ti danas nešto skriva...'
const KEY = 'planer-2027:nebo'

test.beforeEach(async ({ page }) => {
  const sealed = await seal()
  await page.route('**/nebo.json', (route) => route.fulfill({ json: sealed }))
  await page.clock.install({ time: NOW })
})

const at = (page: Page, time: string) => page.clock.setSystemTime(new Date(`${time}:00+01:00`))
const orb = (page: Page) => page.locator('main header').getByRole('button', { name: /^(Sunce|Mjesec)$/ })
const lit = (page: Page) => page.locator('.sky-spark[data-lit]')
const heart = (page: Page) => page.locator('.sky-heart')
const dialog = (page: Page) => page.getByRole('dialog')
const memory = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), KEY)
const recall = (page: Page, value: object) => page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, JSON.stringify(value)] as const)

async function tapOrb(page: Page, times = 5) {
  for (let i = 0; i < times; i++) await orb(page).click()
}
async function unlock(page: Page) {
  await tapOrb(page)
  await dialog(page).getByLabel('Odgovor').fill(WORD)
  await dialog(page).getByRole('button', { name: 'Odgovori' }).click()
  await expect(dialog(page)).toHaveAccessibleName('Sad mi daj pusu')
}
async function kiss(page: Page, ms = 2600) {
  await page.locator('.sky-hold').dispatchEvent('pointerdown', { pointerId: 1, button: 0, pointerType: 'touch' })
  await page.waitForTimeout(ms)
}
const release = (page: Page) => page.locator('.sky-hold').dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' })

test('zvjezdice: četiri dodira, stanka od 5 sekundi i peti dodir', async ({ page }) => {
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await expect(heart(page)).toBeVisible()
  await tapOrb(page, 4)
  await expect(lit(page)).toHaveCount(4)
  await page.clock.fastForward(4000)
  await expect(lit(page)).toHaveCount(4)
  await page.clock.fastForward(1500)
  await expect(lit(page)).toHaveCount(0)
  await tapOrb(page, 4)
  await page.clock.fastForward(700)
  await expect(lit(page)).toHaveCount(4)
  await expect(dialog(page)).toBeHidden()
  await tapOrb(page, 1)
  await expect(lit(page)).toHaveCount(5)
  await expect(dialog(page)).toHaveAccessibleName('Tko te najviše voli?')
  await dialog(page).getByRole('button', { name: 'Zatvori' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(lit(page)).toHaveCount(0)
  // Na drugim danima nema ni sunca ni srca.
  await openDay(page, '#/dan/2027-01-13', 'Srijeda, 13. siječnja')
  await expect(orb(page)).toHaveCount(0)
  await expect(heart(page)).toHaveCount(0)
})

const running = (page: Page, selector: string) => page.locator(selector).evaluate((e) => e.getAnimations().length)

/** Zaustavljen sat: vrijeme teče samo kad ga test pomakne. */
async function stopped(page: Page, first: string) {
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await recall(page, { first })
  await page.clock.pauseAt(new Date('2027-01-14T10:05:00+01:00'))
  await page.reload()
  await expect(heart(page)).toBeVisible()
}

test('srce zasvijetli nakon 3 sekunde, zatim svakih 8, a prvi dan bez njihanja', async ({ page }) => {
  await stopped(page, '2027-01-14')
  await page.clock.runFor(2800)
  expect(await running(page, '.sky-heart')).toBe(0)
  await page.clock.runFor(400)
  expect(await running(page, '.sky-heart')).toBe(1)
  expect(await running(page, '.hero-orb')).toBe(0)
  await expect.poll(() => running(page, '.sky-heart')).toBe(0)
  await page.clock.runFor(7600)
  expect(await running(page, '.sky-heart')).toBe(0)
  await page.clock.runFor(400)
  expect(await running(page, '.sky-heart')).toBe(1)
})

test('od drugog dana uz srce se povremeno zanjiše, a uz smanjeno kretanje samo svijetli', async ({ page }) => {
  await stopped(page, '2027-01-13')
  const swayed: number[] = []
  for (const ms of [3100, 8000, 8000, 8000]) {
    await page.clock.runFor(ms)
    swayed.push(await running(page, '.hero-orb'))
    await expect.poll(() => running(page, '.sky-heart')).toBe(0)
  }
  expect(swayed).toEqual([1, 0, 0, 1])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(heart(page)).toBeVisible()
  await page.clock.runFor(3100)
  expect(await running(page, '.hero-orb')).toBe(0)
  const lights = () => heart(page).evaluate((e) => e.getAnimations().flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k))).filter((k) => ['filter', 'transform', 'opacity'].includes(k)))
  expect(new Set(await lights())).toEqual(new Set(['opacity']))
})

test('rečenica uz pozdrav: nakon dva dana od 18 sati, do otkrivanja', async ({ page }) => {
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await expect.poll(async () => (await memory(page)).first).toBe('2027-01-14')
  const height = () => page.locator('.hero').evaluate((e) => e.getBoundingClientRect().height)
  await at(page, '2027-01-15T21:00')
  await page.goto('#/dan/2027-01-15')
  await page.reload()
  await expect(orb(page)).toHaveAccessibleName('Mjesec')
  await expect(page.getByText(HINT)).toHaveCount(0)
  await at(page, '2027-01-16T17:58')
  await page.goto('#/dan/2027-01-16')
  await page.reload()
  await expect(orb(page)).toBeVisible()
  await expect(page.getByText(HINT)).toHaveCount(0)
  const before = await height()
  await at(page, '2027-01-16T18:00')
  await page.reload()
  await expect(page.getByText(HINT)).toBeVisible()
  // Trag ne povećava karticu.
  expect(await height()).toBe(before)
  await unlock(page)
  await dialog(page).press('Escape')
  await expect(page.getByText(HINT)).toHaveCount(0)
  await expect(heart(page)).toHaveCSS('opacity', '1')
  await page.reload()
  await expect(heart(page)).toHaveCSS('opacity', '1')
  await expect(page.getByText(HINT)).toHaveCount(0)
})

test('tok: krivi i točan odgovor, prekinuto držanje, poruke po danima', async ({ page }) => {
  test.setTimeout(90_000)
  await seed(page, {})
  await tapOrb(page)
  const answer = dialog(page).getByLabel('Odgovor')
  for (const wrong of ['Kriva', 'Probn']) {
    await answer.fill(wrong)
    await answer.press('Enter')
    await expect(dialog(page).getByText('Hmm, razmisli još malo...')).toBeVisible()
  }
  expect(await memory(page)).toEqual({ first: '2027-01-14' })
  await answer.fill(`  ${WORD.toUpperCase()} `)
  await answer.press('Enter')
  await expect(dialog(page)).toHaveAccessibleName('Sad mi daj pusu')

  // Prekinuto držanje isprazni srce, pa se poruka ne pojavi.
  const level = () => page.locator('.sky-hold rect').evaluate((e) => Number(e.getAttribute('y')))
  await kiss(page, 900)
  expect(await level()).toBeLessThan(19)
  await release(page)
  await expect.poll(level).toBe(19.5)
  await expect(dialog(page)).toHaveAccessibleName('Sad mi daj pusu')

  // Dva prsta: puni se dok je bar jedan na srcu.
  await page.locator('.sky-hold').dispatchEvent('pointerdown', { pointerId: 2, button: 0, pointerType: 'touch' })
  await kiss(page, 500)
  await release(page)
  await expect(dialog(page)).toHaveAccessibleName('Poruka za tebe')
  await expect(dialog(page).getByText(FAKE.messages[0])).toBeVisible()
  await expect(dialog(page).getByText('Nova te čeka sutra')).toHaveCount(0)
  expect(await page.locator('.sky-hearts').evaluate((e) => e.getAnimations({ subtree: true }).length)).toBeGreaterThan(5)
  await dialog(page).getByRole('button', { name: 'Zatvori' }).click()

  // Isti dan, nakon ponovnog otvaranja: bez pitanja, ista poruka.
  await page.reload()
  await tapOrb(page)
  await expect(dialog(page)).toHaveAccessibleName('Sad mi daj pusu')
  await page.locator('.sky-hold').focus()
  await page.keyboard.down('Space')
  await expect(dialog(page)).toHaveAccessibleName('Poruka za tebe')
  await page.keyboard.up('Space')
  await expect(dialog(page).getByText(FAKE.messages[0])).toBeVisible()
  await expect(dialog(page).getByText('Nova te čeka sutra')).toBeVisible()

  for (const [day, message] of [['15', 1], ['16', 2], ['17', 0]] as const) {
    await at(page, `2027-01-${day}T10:00`)
    await page.goto(`#/dan/2027-01-${day}`)
    await page.reload()
    await tapOrb(page)
    await expect(dialog(page)).toHaveAccessibleName('Sad mi daj pusu')
    await kiss(page)
    await expect(dialog(page).getByText(FAKE.messages[message])).toBeVisible()
    await expect(dialog(page).getByText('Nova te čeka sutra')).toHaveCount(0)
  }
  // Ništa od toga nije u bazi, pa ni u sigurnosnoj kopiji.
  expect(JSON.stringify(await read(page, 'settings'))).not.toContain((await memory(page)).key)
  // Izgubljen ili neispravan ključ: samo ponovno pita.
  await recall(page, { ...(await memory(page)), key: 'AAAA' })
  await page.reload()
  await tapOrb(page)
  await expect(dialog(page)).toHaveAccessibleName('Tko te najviše voli?')
})

for (const [name, share, copy, status] of [
  ['izbornik za dijeljenje', true, true, ''], ['kopira tekst kad dijeljenja nema', false, true, 'Tekst je kopiran.'], ['ni dijeljenje ni kopiranje', false, false, 'Dijeljenje ovdje nije dostupno.'],
] as const) {
  test(`pošalji pusu: ${name}`, async ({ page }) => {
    await page.addInitScript(([share, copy]) => {
      const sent: string[] = []
      Object.assign(window, { sent })
      Object.defineProperty(navigator, 'share', { value: share ? async ({ text }: ShareData) => { sent.push(`podijeljeno: ${text}`) } : undefined })
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { if (!copy) throw new Error('nema'); sent.push(`kopirano: ${text}`) } } })
    }, [share, copy] as const)
    await seed(page, {})
    await unlock(page)
    await kiss(page)
    await dialog(page).getByRole('button', { name: 'Pošalji pusu' }).click()
    if (status) await expect(dialog(page).getByText(status)).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { sent: string[] }).sent)).toEqual(share ? [`podijeljeno: ${FAKE.share}`] : copy ? [`kopirano: ${FAKE.share}`] : [])
  })
}

test('Postavke: srce uz mjesec može se isključiti tek nakon otkrivanja', async ({ page }) => {
  await seed(page, {})
  const toggle = page.getByRole('switch', { name: 'Srce uz mjesec' })
  await page.goto('#/postavke')
  await expect(page.getByRole('region', { name: 'Izgled' })).toBeVisible()
  await expect(page.getByText('Srce uz mjesec')).toHaveCount(0)
  await page.goto('#/dan/2027-01-14')
  await unlock(page)
  await dialog(page).press('Escape')
  await page.goto('#/postavke')
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await page.reload()
  await expect(toggle).not.toBeChecked()
  expect(JSON.stringify(await read(page, 'settings'))).not.toMatch(/heart/i)

  await page.goto('#/dan/2027-01-14')
  await expect(orb(page)).toBeVisible()
  await expect(heart(page)).toHaveCount(0)
  await tapOrb(page, 4)
  await expect(lit(page)).toHaveCount(4)
  await tapOrb(page, 1)
  await expect(dialog(page)).toHaveAccessibleName('Sad mi daj pusu')
  await dialog(page).press('Escape')
  await page.goto('#/postavke')
  await toggle.click()
  await page.goto('#/dan/2027-01-14')
  await expect(heart(page)).toBeVisible()
})

test('smanjeno kretanje: samo se pale zvjezdice i srce', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await seed(page, {})
  await tapOrb(page, 3)
  await expect(lit(page)).toHaveCount(3)
  expect(await running(page, '.hero-orb')).toBe(0)
  await tapOrb(page, 2)
  await dialog(page).getByLabel('Odgovor').fill(WORD)
  await dialog(page).getByLabel('Odgovor').press('Enter')
  await kiss(page)
  await expect(dialog(page)).toHaveAccessibleName('Poruka za tebe')
  expect(await page.locator('.sky-hearts').evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0)
})

test('dodirna površina, srce i zvjezdice ne prekrivaju pozdrav, vatricu ni gumbe', async ({ page }) => {
  test.setTimeout(90_000)
  await seed(page, {})
  await recall(page, { first: '2027-01-01' })
  const times = ['00:30', '05:00', '07:20', '08:00', '09:00', '13:12', '15:30', '16:15', '17:00', '19:05', '22:00']
  for (const name of ['', 'Duže Probno Ime']) {
    await put(page, { ...goalDays({ '2027-01-12': 1, '2027-01-13': 1 }), settings: [{ ...ACCOUNT.settings[0], ...(name && { name }) }] })
    for (const time of times) {
      await at(page, `2027-01-14T${time}`)
      await page.reload()
      await expect(page.locator('.hero-streak')).toContainText('2 dana zaredom')
      for (const [width, height] of [[375, 667], [430, 932], [852, 393], [744, 1133], [820, 1180], [1180, 820], [1440, 900]]) {
        await page.setViewportSize({ width, height })
        // Površina se namjesti čim preglednik javi novu širinu.
        await expect.poll(() => page.evaluate(() => {
          const box = (e: Element) => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { left, top, right, bottom } }
          const text = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()] }
          const all = (s: string) => [...document.querySelectorAll(s)]
          const hero = box(document.querySelector('.hero')!)
          // Tekst u <time> raspon vraća dvaput: kao element i kao tekst.
          const texts = all('.hero-text h1, .hero-text p').flatMap(text).filter((a, i, rects) => rects.findIndex((b) => a.top === b.top && a.left === b.left) === i)
          const side = all('.hero-side a, .hero-side button').map(box)
          const cross = (a: DOMRect | typeof hero, b: DOMRect | typeof hero) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5
          const button = box(document.querySelector('.sky-button')!)
          const orb = box(document.querySelector('.hero-orb')!)
          const [x, y] = [(orb.left + orb.right) / 2, (orb.top + orb.bottom) / 2]
          return {
            size: Math.min(button.right - button.left, button.bottom - button.top) >= 43.9,
            covers: [...texts.map(letters), ...side].filter((b) => cross(b, button)).map((b) => [b, button, x, y]),
            // Dodir na samo sunce uvijek radi.
            misses: x < button.left || x > button.right || y < button.top || y > button.bottom,
            marks: all('.sky-heart, .sky-spark').map(box).filter((m) => [...texts.map(letters), ...side].some((b) => cross(b, m)) || m.left < hero.left || m.right > hero.right || m.top < hero.top).length,
            // Okvir slova viši je od samih slova za petinu na svakoj strani.
            texts: texts.map(letters).flatMap((a, i, all) => all.filter((b, k) => k > i && cross(a, b)).map((b) => [a, b])),
          }
          function letters({ left, top, right, bottom, height }: DOMRect) { return { left, right, top: top + height / 5, bottom: bottom - height / 5 } }
        }), { message: `${width}x${height}, ${time}, ${name || 'bez imena'}` }).toEqual({ size: true, covers: [], misses: false, marks: 0, texts: [] })
      }
    }
  }
})

for (const [name, phone] of [['izgled iznenađenja', false], ['izgled iznenađenja na iPhoneu', true]] as const) {
  test(name, phone ? {} : { tag: '@sve' }, async ({ page }, info) => {
    if (phone) await page.setViewportSize({ width: 375, height: 667 })
    const label = phone ? 'nebo-iphone' : 'nebo'
    await seed(page, {})
    await recall(page, { first: '2027-01-01' })
    await at(page, '2027-01-14T20:00')
    await page.reload()
    await expect(page.getByText(HINT)).toBeVisible()
    await tapOrb(page, 4)
    await expect(lit(page)).toHaveCount(4)
    await look(page, info, `${label}-trag`, { only: [HINT, 'Dobra večer', 'Četvrtak, 14. siječnja'] })
    await page.clock.fastForward(6000)
    await tapOrb(page)
    await dialog(page).getByLabel('Odgovor').fill('Kriva')
    await dialog(page).getByLabel('Odgovor').press('Enter')
    await expect(dialog(page).getByText('Hmm, razmisli još malo...')).toBeVisible()
    await look(page, info, `${label}-pitanje`, { dialog: true })
    await dialog(page).getByLabel('Odgovor').fill(WORD)
    await dialog(page).getByLabel('Odgovor').press('Enter')
    await expect(dialog(page)).toHaveAccessibleName('Sad mi daj pusu')
    await kiss(page, 800)
    await look(page, info, `${label}-srce`, { dialog: true })
    await kiss(page)
    await expect(dialog(page)).toHaveAccessibleName('Poruka za tebe')
    await look(page, info, `${label}-poruka`, { dialog: true })
    await dialog(page).press('Escape')
    await page.goto('#/postavke')
    await expect(page.getByRole('switch', { name: 'Srce uz mjesec' })).toBeVisible()
    await look(page, info, `${label}-postavke`, phone ? { only: ['Srce uz mjesec'] } : {})
  })
}
