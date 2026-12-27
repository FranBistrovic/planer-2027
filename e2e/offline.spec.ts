import { expect, test } from '@playwright/test'

test('nakon prvog otvaranja radi bez mreže', { tag: '@oba' }, async ({ page, context }) => {
  await page.goto('')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}))
  await context.setOffline(true)
  await page.goto('about:blank')
  await page.goto('#/tjedan/2027-01-04')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('4. – 10. siječnja')
  await page.getByRole('link', { name: 'Početna' }).click()
  await expect(page.getByRole('button', { name: /^Dodaj u / })).toHaveCount(7)
})
