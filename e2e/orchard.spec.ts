import { expect, test, type Page } from '@playwright/test'
import { heading, layoutProblems, NOW } from './helpers'
import { nonPurplePixels, orchardBoxes, textContrasts } from './pixels'

const card = (page: Page) => page.getByRole('region', { name: /^Voćnjak/ })
const island = (page: Page) => page.getByRole('group', { name: 'Otok voćnjaka' })
const spots = (page: Page) => island(page).locator('a')
const spot = (page: Page, label: string) => island(page).locator(`a[aria-label="${label}"]`)

/** Upisuje dane: broj ispunjenih ciljeva po datumu (tekućina, pa koraci, pa san). */
async function grow(page: Page, days: Record<string, number>) {
  await page.evaluate((days) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('planer-2027')
    open.onsuccess = () => {
      const tx = open.result.transaction(['drinks', 'steps', 'sleep'], 'readwrite')
      for (const [date, goals] of Object.entries(days)) {
        if (goals > 0) tx.objectStore('drinks').put({ id: date, date, ml: 2000, createdAt: 1, updatedAt: 1 })
        if (goals > 1) tx.objectStore('steps').put({ date, count: 10_000, updatedAt: 1 })
        if (goals > 2) tx.objectStore('sleep').put({ date, bedTime: '23:00', wakeTime: '07:00', updatedAt: 1 })
      }
      tx.oncomplete = () => { open.result.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }), days)
  await page.reload()
}

const january = (count: number, goals: (i: number) => number) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`2027-01-${String(i + 1).padStart(2, '0')}`, goals(i)]))

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
  await page.goto('#/self-care/2027-01-14')
  await expect(card(page)).toBeVisible()
})

test('prazan otok: samo današnje mjesto i kratak opis', async ({ page }) => {
  await expect(spots(page)).toHaveCount(1)
  await expect(spot(page, 'Četvrtak, 14. siječnja, prazno mjesto, danas')).toHaveCount(1)
  await expect(card(page)).toContainText('U siječnju0 stabalaPrvi ispunjeni cilj donosi klicu')
})

test('biljka raste sa svakim ciljem, a poništavanje je vraća', async ({ page }) => {
  await page.getByRole('button', { name: 'Drugi iznos' }).click()
  await page.getByLabel('Količina u ml').fill('2000')
  await page.keyboard.press('Enter')
  await expect(spot(page, 'Četvrtak, 14. siječnja, klica, danas')).toHaveCount(1)
  await expect(card(page).getByRole('group', { name: 'Cilj: Tekućina' }).getByRole('img', { name: 'cilj ispunjen' })).toBeVisible()
  await expect(island(page).locator('.island-growing')).toHaveCSS('animation-name', 'grow')

  await page.getByRole('button', { name: 'Upiši korake' }).click()
  await page.getByLabel('Ukupan broj koraka za dan').fill('10000')
  await page.keyboard.press('Enter')
  await expect(spot(page, 'Četvrtak, 14. siječnja, mladica, danas')).toHaveCount(1)
  // Dok se dijalog ne zatvori, ostatak ekrana ne prima unos.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByLabel('Točno vrijeme buđenja').fill('07:30')
  await page.getByLabel('Točno vrijeme buđenja').blur()
  await expect(spot(page, 'Četvrtak, 14. siječnja, stablo, danas')).toHaveCount(1)
  await expect(card(page)).toContainText('1 stablo')

  await page.getByRole('button', { name: 'Poništi 2.000' }).click()
  await expect(spot(page, 'Četvrtak, 14. siječnja, mladica, danas')).toHaveCount(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Dodaj 500 ml' }).click({ clickCount: 4, delay: 20 })
  await expect(spot(page, 'Četvrtak, 14. siječnja, stablo, danas')).toHaveCount(1)
  await expect(island(page).locator('.island-growing')).toHaveCSS('animation-name', 'none')
})

test('mjesec, godina i povratak s biljke na isto mjesto', async ({ page }) => {
  // Unos za budući dan ne crta se prije tog dana.
  await grow(page, { '2026-12-31': 3, '2026-12-05': 1, '2027-01-02': 3, '2027-01-03': 2, '2027-01-20': 3 })
  await expect(spots(page)).toHaveCount(3)
  await expect(card(page)).toContainText('U siječnju1 stablo1 mladica')

  await page.getByRole('button', { name: 'Prethodni mjesec' }).click()
  await expect(card(page).getByRole('heading')).toHaveText('Voćnjak, prosinac 2026.')
  await expect(card(page)).toContainText('U prosincu1 stablo1 klica')
  // Dodir na biljku otvara njezin dan, a natrag vodi na isti mjesec.
  const plant = (await spot(page, 'Četvrtak, 31. prosinca, stablo').boundingBox())!
  await page.mouse.click(plant.x + plant.width / 2, plant.y + plant.height / 2)
  await expect(heading(page)).toHaveText('Četvrtak, 31. prosinca')
  await page.goBack()
  await expect(card(page).getByRole('heading')).toHaveText('Voćnjak, prosinac 2026.')

  await page.getByRole('button', { name: 'Godina' }).click()
  await expect(card(page).getByRole('heading')).toHaveText('Voćnjak 2026.')
  await expect(card(page).locator('.island-month')).toHaveCount(12)
  await page.getByRole('button', { name: 'Sljedeća godina' }).click()
  await expect(card(page)).toContainText('U 2027. godini1 stablo1 mladica')
  await expect(page.getByRole('button', { name: 'Veljača', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Siječanj, 1 stablo' }).click()
  await expect(card(page).getByRole('heading')).toHaveText('Voćnjak, siječanj 2027.')
  await expect(page.getByRole('button', { name: 'Mjesec', exact: true })).toBeFocused()

  // Drugi dan opet pokazuje svoj mjesec.
  await page.getByRole('button', { name: 'Prethodni mjesec' }).click()
  await page.getByRole('link', { name: 'Prethodni dan' }).click()
  await expect(card(page).getByRole('heading')).toHaveText('Voćnjak, siječanj 2027.')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`izgled otoka: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme })
    await page.clock.setSystemTime(new Date('2027-01-31T10:00:00+01:00'))
    const check = async (name: string) => {
      await page.evaluate(() => document.fonts.ready)
      expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5)), name).toEqual([])
      const path = `test-results/snimke/${info.project.name}-${colorScheme}-${name}.png`
      expect(nonPurplePixels(await page.screenshot({ path, scale: 'css' }), await orchardBoxes(page)), name).toEqual([])
      expect(await layoutProblems(page), name).toEqual({ small: [], overflow: 0 })
    }
    await grow(page, january(16, (i) => i % 4))
    await expect(spots(page)).toHaveCount(13)
    await check('otok-sredina')
    await grow(page, january(31, () => 3))
    await expect(card(page)).toContainText('31 stablo')
    await check('otok-pun')
    // Svako od 31 stabla može se zasebno dodirnuti u sredini svoje površine.
    expect(await spots(page).evaluateAll((all) => all.filter((a) => {
      const box = a.querySelector('.island-touch')!.getBoundingClientRect()
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('a') !== a
    }).map((a) => a.getAttribute('aria-label')))).toEqual([])
    await page.getByRole('button', { name: 'Godina' }).click()
    await expect(card(page).locator('.island-month')).toHaveCount(12)
    await check('otok-godina')
    await page.setViewportSize({ width: 744, height: 1133 })
    await page.getByRole('button', { name: 'Mjesec', exact: true }).click()
    await expect(spots(page)).toHaveCount(31)
    await check('otok-mini')
    // Najmanje slike: iPad mini u oba smjera, i u Safariju s trakom adrese.
    for (const [width, height] of [[744, 1133], [1133, 744], [1133, 660]]) {
      await page.setViewportSize({ width, height })
      const touch = await island(page).locator('.island-touch').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width))
      expect(Math.min(...touch), `${width}x${height}`).toBeGreaterThanOrEqual(44)
    }
  })
}
