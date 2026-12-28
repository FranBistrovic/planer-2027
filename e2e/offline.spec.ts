import { expect, test } from '@playwright/test'

test('nakon prvog otvaranja radi bez mreže', { tag: '@oba' }, async ({ page, context }) => {
  await page.goto('')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}))
  await context.setOffline(true)
  await page.goto('about:blank')
  await page.goto('#/tjedan/2027-01-04')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('4. – 10. siječnja')
  await page.getByRole('link', { name: 'Početna' }).click()
  await expect(page.getByText('Nemaš obaveza')).toBeVisible()
  // Šifrirani zapis dio je instalirane aplikacije.
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Sunce|Mjesec)$/ }).click()
  await page.getByLabel('Odgovor').fill('nije to')
  await page.getByLabel('Odgovor').press('Enter')
  await expect(page.getByText('Hmm, razmisli još malo...')).toBeVisible({ timeout: 15_000 })
})
