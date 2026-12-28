import { expect, test, type Page } from '@playwright/test'
import { goalDays, heading, NOW, put } from './helpers'

const card = (page: Page) => page.getByRole('region', { name: /^Voćnjak/ })
const meadow = (page: Page) => page.getByRole('group', { name: 'Livada voćnjaka' })
const spots = (page: Page) => meadow(page).locator('a')
const spot = (page: Page, label: string) => meadow(page).locator(`a[aria-label="${label}"]`)

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
  await page.goto('#/self-care/2027-01-14')
  await expect(card(page)).toBeVisible()
})

test('biljka raste sa svakim ciljem, a poništavanje je vraća', async ({ page }) => {
  // Prazna livada: samo današnje mjesto i kratak opis.
  await expect(spots(page)).toHaveCount(1)
  await expect(spot(page, 'Četvrtak, 14. siječnja, prazno mjesto, danas')).toHaveCount(1)
  await expect(card(page)).toContainText('U siječnju0 stabalaPrvi ispunjeni cilj donosi klicu')

  await page.getByRole('button', { name: 'Drugi iznos' }).click()
  await page.getByLabel('Količina u ml').fill('2000')
  await page.keyboard.press('Enter')
  await expect(spot(page, 'Četvrtak, 14. siječnja, klica, danas')).toHaveCount(1)
  await expect(card(page).getByRole('group', { name: 'Cilj: Tekućina' }).getByRole('img', { name: 'cilj ispunjen' })).toBeVisible()
  await expect(meadow(page).locator('.meadow-growing')).toHaveCSS('animation-name', 'grow')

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
  await expect(meadow(page).locator('.meadow-growing')).toHaveCSS('animation-name', 'none')
})

test('mjesec, godina i povratak s biljke na isto mjesto', async ({ page }) => {
  // Unos za budući dan ne crta se prije tog dana.
  await put(page, goalDays({ '2026-12-31': 3, '2026-12-05': 1, '2027-01-02': 3, '2027-01-03': 2, '2027-01-20': 3 }))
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
  await expect(card(page).locator('.meadow-month')).toHaveCount(12)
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
