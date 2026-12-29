import { expect, type Page } from '@playwright/test'

export const card = (page: Page) => page.getByRole('region', { name: 'Sinkronizacija' })
export const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

/** Kopija, e-mail i kod, do pitanja o ključu. */
export async function signIn(page: Page, email: string) {
  await page.goto('#/postavke')
  await card(page).getByRole('button', { name: 'Uključi sinkronizaciju' }).click()
  await dialog(page, 'Uključi sinkronizaciju').getByRole('button', { name: 'Spremi kopiju i nastavi' }).click()
  await dialog(page, 'Prijava').getByLabel('E-mail').fill(email)
  await page.getByRole('button', { name: 'Pošalji kod' }).click()
  await dialog(page, 'Upiši kod iz e-maila').getByLabel('Kod', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Prijavi se' }).click()
}

/** Uključuje prvi uređaj i vraća ključ. */
export async function enableFirst(page: Page, email: string): Promise<string> {
  await signIn(page, email)
  await expect(dialog(page, 'Spremi ključ')).toBeVisible()
  const key = (await dialog(page, 'Spremi ključ').getByLabel('Ključ', { exact: true }).locator('span').allTextContents()).join('-')
  await page.getByRole('button', { name: 'Ključ je spremljen' }).click()
  await dialog(page, 'Provjeri ključ').getByLabel('Zadnja 4 znaka').fill(key.slice(-4).toLowerCase())
  await page.getByRole('button', { name: 'Uključi', exact: true }).click()
  await expect(card(page)).toContainText('Sve je usklađeno')
  await expect(page.getByRole('dialog')).toBeHidden()
  return key
}

export async function enableSecond(page: Page, email: string, key: string) {
  await signIn(page, email)
  await dialog(page, 'Upiši ključ').getByLabel('Ili prepiši ključ').fill(key)
  await page.getByRole('button', { name: 'Preuzmi planer' }).click()
  await expect(card(page)).toContainText('Sve je usklađeno')
}
