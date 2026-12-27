import { expect, test } from '@playwright/test'
import { addTask, group, heading, layoutProblems, NOW, openDay, TODAY } from './helpers'
import { nonPurplePixels, textContrasts } from './pixels'

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
  await openDay(page, '', 'Četvrtak, 14. siječnja')
})

test('brzi unos, kvačica, uređivanje i brisanje ostaju nakon osvježavanja', async ({ page }) => {
  await expect(page.getByText('Odaberi kategoriju i upiši prvu obavezu')).toBeVisible()
  await addTask(page, 'Faks', 'Prva obaveza')
  // Polje ostaje otvoreno za sljedeći unos.
  await page.keyboard.type('Druga obaveza')
  await page.getByRole('button', { name: 'Spremi obavezu' }).click()
  await expect(page.getByText('0 od 2 gotovo')).toBeVisible()
  await page.keyboard.press('Enter') // prazan unos ne stvara obavezu

  await page.getByRole('checkbox', { name: 'Gotovo: Prva obaveza' }).click()
  await expect(page.getByText('1 od 2 gotovo')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Gotovo: Prva obaveza' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Gotovo: Druga obaveza' })).not.toBeChecked()

  await page.getByRole('button', { name: 'Uredi: Druga obaveza' }).click()
  const dialog = page.getByRole('dialog', { name: 'Obaveza' })
  await dialog.getByLabel('Naslov').fill('Izmijenjena')
  await dialog.getByLabel('Kategorija').selectOption('Posao')
  await dialog.getByLabel('Bilješka').fill('ponijeti mapu')
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  await expect(group(page, 'Posao').getByRole('button', { name: 'Uredi: Izmijenjena' })).toContainText('ponijeti mapu')

  await page.getByRole('button', { name: 'Uredi: Izmijenjena' }).click()
  await dialog.getByRole('button', { name: 'Obriši' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Potvrdi brisanje' }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  await expect(page.getByText('1 od 1 gotovo')).toBeVisible()
  await expect(page.getByText('Izmijenjena')).toHaveCount(0)
})

test('zaostale, bez datuma i premještanje na drugi dan', async ({ page }) => {
  await openDay(page, '#/dan/2026-12-31', 'Četvrtak, 31. prosinca')
  await addTask(page, 'Posao', 'Stara')
  await openDay(page, '#/dan/2027-01-20', 'Srijeda, 20. siječnja')
  await addTask(page, 'Posao', 'Buduća')
  await addTask(page, 'Zabava', 'Jednom')

  const dialog = page.getByRole('dialog', { name: 'Obaveza' })
  await page.getByRole('button', { name: 'Uredi: Jednom' }).click()
  await dialog.getByRole('button', { name: 'Bez datuma' }).click()
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByText('Obaveza bez datuma vidi se na današnjem danu')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Uredi: Jednom' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Danas' }).click()
  await expect(heading(page)).toHaveText('Četvrtak, 14. siječnja')
  await expect(page.getByRole('button', { name: 'Uredi: Stara, zaostalo' })).toContainText('Zaostalo od 31. 12. 2026.')
  await expect(page.getByRole('button', { name: 'Uredi: Jednom' })).toContainText('Bez datuma')
  await expect(page.getByText('Buduća')).toHaveCount(0)
  await expect(page.getByText('0 od 2 gotovo, zaostalo: 1')).toBeVisible()

  // Dovršena zaostala ostaje danas i na svom danu, a sutra je više nema.
  await page.getByRole('checkbox', { name: 'Gotovo: Stara' }).click()
  await expect(page.getByText('1 od 2 gotovo')).toBeVisible()
  await page.clock.fastForward('24:00:00')
  await expect(heading(page)).toHaveText('Petak, 15. siječnja')
  await expect(page.getByRole('button', { name: 'Uredi: Jednom' })).toBeVisible()
  await expect(page.getByText('Stara')).toHaveCount(0)
})

test('nova kategorija s ikonom i nijansom', async ({ page }) => {
  await page.getByRole('button', { name: 'Nova kategorija' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nova kategorija' })
  await expect(dialog.getByLabel('Naziv')).toBeFocused()
  expect((await layoutProblems(page)).small).toEqual([])
  await dialog.getByLabel('Naziv').fill('Putovanja')
  await dialog.getByRole('radio', { name: 'Nijansa 5 od 6' }).check()
  await dialog.getByRole('radio', { name: 'Avion' }).check()
  await dialog.getByRole('button', { name: 'Stvori' }).click()

  await expect(page.getByRole('textbox', { name: 'Nova obaveza u kategoriji Putovanja' })).toBeFocused()
  await page.keyboard.type('Kupiti kartu')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Uredi: Kupiti kartu' })).toBeVisible()
  await page.reload()
  const icon = group(page, 'Putovanja').locator('span[style*="--n5"] svg path')
  await expect(icon).toHaveAttribute('d', /^M20\.5 4/)
  await expect(page.getByRole('button', { name: 'Uredi: Kupiti kartu' })).toBeVisible()
})

test('povratkom na Dan sve se vidi u prvom iscrtavanju', async ({ page }) => {
  await addTask(page, 'Faks', 'Odmah vidljiva')
  await page.getByRole('link', { name: 'Tjedan', exact: true }).click()
  await expect(heading(page)).toHaveText('11. – 17. siječnja')
  // Stanje prvog okvira nakon prijelaza, prije nego baza stigne odgovoriti.
  const first = await page.evaluate((hash) => new Promise<string>((resolve) => {
    new MutationObserver(() => {
      const title = document.querySelector('h1')!.textContent!
      if (title.startsWith('Četvrtak')) resolve(document.querySelector('main')!.textContent!)
    }).observe(document.querySelector('main')!, { childList: true, subtree: true, characterData: true })
    ;[...document.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === hash)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }), TODAY)
  expect(first).toContain('Odmah vidljiva')
  expect(first).toContain('Liječnik')
})

test('ponoć ne prekida započet unos', async ({ page }) => {
  await page.getByRole('button', { name: 'Dodaj u Faks' }).click()
  await page.keyboard.type('Kasni unos')
  await page.clock.fastForward('14:01:00')
  await expect(heading(page)).toHaveText('Četvrtak, 14. siječnja')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('Petak, 15. siječnja')
  await expect(page.getByRole('button', { name: 'Uredi: Kasni unos, zaostalo' })).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`popunjene obaveze i dijalozi: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme })
    await openDay(page, '#/dan/2027-01-12', 'Utorak, 12. siječnja')
    await addTask(page, 'Faks', 'Zaostala obaveza s dugim naslovom koji ide u dva reda')
    await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
    await addTask(page, 'Faks', 'Gotova obaveza')
    await page.getByRole('checkbox', { name: 'Gotovo: Gotova obaveza' }).click()
    await addTask(page, 'Posao', 'Obična obaveza')
    await page.reload()
    await expect(page.getByText('1 od 3 gotovo, zaostalo: 1')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    const check = async (name: string) => {
      expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5)), name).toEqual([])
      const path = `test-results/snimke/${info.project.name}-${colorScheme}-${name}.png`
      expect(nonPurplePixels(await page.screenshot({ path, scale: 'css' })), name).toEqual([])
      expect(await layoutProblems(page), name).toEqual({ small: [], overflow: 0 })
    }
    await check('Dan-obaveze')
    await page.getByRole('button', { name: 'Uredi: Obična obaveza' }).click()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-dijalog-obaveza.png`, scale: 'css' })
    expect((await layoutProblems(page)).small).toEqual([])
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Nova kategorija' }).click()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-dijalog-kategorija.png`, scale: 'css' })
  })
}
