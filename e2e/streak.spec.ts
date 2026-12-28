import { expect, test, type Page } from '@playwright/test'
import { dayTitle, goalDays, heading, NOW, put, seed } from './helpers'

const badge = (page: Page) => page.locator('.hero-streak')
const flame = (page: Page) => page.locator('.flame')
const orchard = (page: Page) => page.getByRole('region', { name: /^Voćnjak/ })
const undo = (page: Page) => page.getByRole('region', { name: 'Tekućina' }).getByRole('button', { name: /^Poništi/ })

async function drink(page: Page, ml: string) {
  await page.getByRole('button', { name: 'Drugi iznos' }).click()
  await page.getByLabel('Količina u ml').fill(ml)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test.beforeEach(async ({ page }) => { await page.clock.install({ time: NOW }) })

test('prvi dan: vatrica se upali jednom, a ponovno ispunjen cilj je ne pali opet', async ({ page }) => {
  await seed(page, {})
  await expect(badge(page)).toHaveText('Danas počinje novi niz')
  await expect(flame(page)).not.toHaveAttribute('data-lit')
  await drink(page, '2000')
  await expect(badge(page)).toHaveText('1 dan zaredom')
  await expect(flame(page)).toHaveAttribute('data-lit')
  await page.evaluate(() => scrollTo(0, 0))
  await expect(flame(page)).toHaveAttribute('data-ignite', 'small')
  await expect(page.locator('.flame-body')).toHaveCSS('animation-name', 'ignite')

  await undo(page).click()
  await expect(badge(page)).toHaveText('Danas počinje novi niz')
  await expect(flame(page)).not.toHaveAttribute('data-lit')
  await drink(page, '2000')
  await expect(flame(page)).toHaveAttribute('data-lit')
  await page.evaluate(() => scrollTo(0, 0))
  await expect(badge(page)).toBeInViewport()
  await expect(flame(page)).not.toHaveAttribute('data-ignite')

  await badge(page).click()
  await expect(heading(page)).toHaveText('Self care')
  await expect(orchard(page)).toContainText('1 dan zaredom, najduži niz 1 dan')
  await expect(flame(page)).not.toHaveAttribute('data-ignite')
})

test('sedmi dan je svečaniji, a smanjeno kretanje ga ne animira', async ({ page }) => {
  await seed(page, goalDays(Object.fromEntries([8, 9, 10, 11, 12, 13].map((d) => [`2027-01-${String(d).padStart(2, '0')}`, 1]))))
  await expect(badge(page)).toHaveText('6 dana zaredom')
  await badge(page).click()
  await expect(orchard(page)).toContainText('6 dana zaredom, najduži niz 6 dana')
  await drink(page, '2000')
  await expect(orchard(page)).toContainText('7 dana zaredom, najduži niz 7 dana')
  await page.evaluate(() => scrollTo(0, 0))
  await expect(flame(page)).toHaveAttribute('data-ignite', 'big')
  await expect(page.locator('.flame-spark').first()).toHaveCSS('animation-name', 'spark')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const part of ['.flame-body', '.flame-glow', '.flame-spark']) await expect(page.locator(part).first()).toHaveCSS('animation-name', 'none')
})

test('unos za prošli dan spaja nizove, a oznake nema na drugim danima', async ({ page }) => {
  await seed(page, goalDays({ '2027-01-10': 1, '2027-01-11': 1, '2027-01-13': 1, '2027-01-20': 1 }))
  await expect(badge(page)).toHaveText('1 dan zaredom')
  await page.getByRole('link', { name: 'Utorak, 12. siječnja' }).click()
  await expect(dayTitle(page)).toHaveText('Utorak, 12. siječnja')
  await expect(badge(page)).toHaveCount(0)
  await drink(page, '2000')
  await page.getByRole('button', { name: 'Danas', exact: true }).click()
  await expect(badge(page)).toHaveText('4 dana zaredom')
  await expect(flame(page)).not.toHaveAttribute('data-lit')
})

test('nakon ponoći ispunjen dan ostaje u nizu, a vatrica je opet obris', async ({ page }) => {
  await seed(page, {})
  await put(page, goalDays({ '2027-01-13': 1, '2027-01-14': 2 }))
  await expect(badge(page)).toHaveText('2 dana zaredom')
  await expect(flame(page)).toHaveAttribute('data-lit')
  await page.clock.fastForward('14:01:00')
  await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')
  await expect(badge(page)).toHaveText('2 dana zaredom')
  await expect(flame(page)).not.toHaveAttribute('data-lit')
  await page.clock.fastForward('24:00:00')
  await expect(dayTitle(page)).toHaveText('Subota, 16. siječnja')
  await expect(badge(page)).toHaveText('Danas počinje novi niz')
})
