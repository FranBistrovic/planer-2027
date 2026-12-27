import { expect, type Page } from '@playwright/test'

export const NOW = new Date('2027-01-14T10:00:00+01:00')
export const TODAY = '#/dan/2027-01-14'

export const heading = (page: Page) => page.getByRole('heading', { level: 1 })
/** Datum prikazan na Početnoj: danas uz pozdrav, a drugim danima kao naslov. */
export const dayTitle = (page: Page) => page.locator('main header time')
export const group = (page: Page, category: string) => page.getByRole('region', { name: category, exact: true })

export async function openDay(page: Page, hash: string, title: string) {
  await page.goto(hash)
  await expect(dayTitle(page)).toHaveText(title)
}

export async function addTask(page: Page, category: string, title: string, time?: string) {
  await page.getByRole('button', { name: `Dodaj u ${category}` }).click()
  await page.getByRole('textbox', { name: `Nova obaveza u kategoriji ${category}` }).fill(title)
  if (time) await page.getByLabel('Vrijeme nove obaveze (neobavezno)').fill(time)
  await page.getByRole('button', { name: 'Spremi obavezu' }).click()
  await expect(group(page, category).getByRole('button', { name: `Uredi: ${title}` })).toBeVisible()
}

/** Dodirne površine manje od 44 px i vodoravno prelijevanje. */
export const layoutProblems = (page: Page) =>
  page.evaluate(() => ({
    small: [...document.querySelectorAll('a, button, input, select, textarea')]
      .filter((e) => e.checkVisibility())
      .map((e) => [e.getAttribute('aria-label') ?? e.textContent, e.getBoundingClientRect()] as const)
      .filter(([, r]) => r.width < 43.9 || r.height < 43.9)
      .map(([t, r]) => `${t} ${r.width}x${r.height}`),
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  }))
