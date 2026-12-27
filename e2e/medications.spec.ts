import { expect, test, type Page } from '@playwright/test'
import { addTask, dayTitle, layoutProblems, NOW, openDay, TODAY } from './helpers'
import { nonPurplePixels, textContrasts } from './pixels'

const card = (page: Page) => page.getByRole('region', { name: 'Lijekovi' })
const dialog = (page: Page) => page.getByRole('dialog')

interface Med { name: string; amount?: string; note?: string; parts?: string[]; times?: Record<string, string>; days?: string[]; start?: string }

/** Bez `parts` je lijek po potrebi. */
async function addMedication(page: Page, { name, amount = '', note = '', parts, times = {}, days, start }: Med) {
  await page.goto('#/postavke')
  await page.getByRole('button', { name: 'Dodaj lijek' }).click()
  await dialog(page).getByLabel('Naziv').fill(name)
  await dialog(page).getByLabel('Količina').fill(amount)
  await dialog(page).getByLabel('Bilješka').fill(note)
  if (!parts) await dialog(page).getByRole('radio', { name: 'Po potrebi' }).check()
  for (const part of parts ?? []) await dialog(page).getByRole('checkbox', { name: part, exact: true }).check()
  for (const [part, time] of Object.entries(times)) await dialog(page).getByLabel(`${part} u`).fill(time)
  if (days) await dialog(page).getByRole('radio', { name: 'Odabrani dani' }).check()
  for (const day of days ?? []) await dialog(page).getByRole('checkbox', { name: day }).check()
  if (start) await dialog(page).getByLabel('Početak').fill(start)
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog(page)).toBeHidden()
}

const showToday = (page: Page) => openDay(page, TODAY, 'Četvrtak, 14. siječnja')

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
  await openDay(page, '', 'Četvrtak, 14. siječnja')
})

test('kartica se pojavljuje tek s lijekom; dodir, dvostruki dodir, ispravak i poništavanje', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Dodaj u Faks' })).toBeVisible()
  await expect(card(page)).toHaveCount(0)
  await addMedication(page, { name: 'Lijek B', parts: ['Navečer', 'Ujutro'], times: { Ujutro: '09:00' } })
  await addMedication(page, { name: 'Lijek A', amount: '1 tableta', parts: ['Ujutro'], times: { Ujutro: '08:00' } })
  await showToday(page)
  await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(['Ujutro', 'Navečer'])
  await expect(card(page).getByRole('checkbox')).toHaveCount(3)
  await expect(card(page).getByRole('checkbox').first()).toHaveAccessibleName('Uzeto: Lijek A, ujutro')
  await expect(card(page).getByText('nije označeno')).toHaveCount(3)
  await expect(page.locator('body')).not.toContainText(/propušten/i)

  const check = card(page).getByRole('checkbox', { name: 'Uzeto: Lijek A, ujutro' })
  await check.dblclick()
  await expect(check).toBeChecked()
  await expect(card(page).getByText('uzeto u 10:00')).toBeVisible()
  await page.reload()
  await expect(check).toBeChecked()

  await card(page).getByRole('button', { name: 'Vrijeme uzimanja: Lijek A' }).click()
  await dialog(page).getByLabel('Vrijeme uzimanja').fill('08:10')
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(card(page).getByText('uzeto u 08:10')).toBeVisible()

  await check.click()
  await expect(check).not.toBeChecked()
  await page.getByRole('button', { name: 'Poništi' }).last().click()
  await expect(card(page).getByText('uzeto u 08:10')).toBeVisible()
})

test('prošli i budući dan', async ({ page }) => {
  await addMedication(page, { name: 'Lijek A', parts: ['Ujutro', 'Navečer'], times: { Ujutro: '08:00' }, start: '2027-01-12' })
  await openDay(page, '#/dan/2027-01-13', 'Srijeda, 13. siječnja')
  // Planirano vrijeme ne postaje stvarno, ni dodirom ni kao ponuđeno u obrascu.
  const morning = card(page).getByRole('button', { name: 'Vrijeme uzimanja: Lijek A, ujutro' })
  await morning.click()
  await expect(dialog(page).getByLabel('Vrijeme uzimanja')).toHaveValue('')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await card(page).getByRole('checkbox', { name: 'Uzeto: Lijek A, ujutro' }).click()
  await expect(morning).toHaveAccessibleName('Vrijeme uzimanja: Lijek A, ujutro, uzeto')
  await card(page).getByRole('checkbox', { name: 'Uzeto: Lijek A, navečer' }).click()
  await card(page).getByRole('button', { name: 'Vrijeme uzimanja: Lijek A, navečer, uzeto', exact: true }).click()
  await dialog(page).getByLabel('Vrijeme uzimanja').fill('21:30')
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(card(page).getByText('uzeto u 21:30')).toBeVisible()

  await openDay(page, '#/dan/2027-01-15', 'Petak, 15. siječnja')
  await expect(card(page)).toContainText('Lijek A')
  await expect(card(page).getByRole('checkbox')).toHaveCount(0)
  await openDay(page, '#/dan/2027-01-11', 'Ponedjeljak, 11. siječnja')
  await expect(card(page)).toHaveCount(0)
})

test('brisanje: samo bez zapisa, uz poništavanje', async ({ page }) => {
  await addMedication(page, { name: 'Lijek A', parts: ['Ujutro'] })
  const row = page.getByRole('button', { name: 'Uredi lijek: Lijek A' })
  await row.click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(row).toHaveCount(0)
  await page.getByRole('button', { name: 'Poništi' }).click()
  await expect(row).toBeVisible()

  await page.getByRole('button', { name: 'Arhiviraj: Lijek A' }).click()
  await expect(page.getByRole('button', { name: 'Obriši: Lijek A' })).toBeVisible()
  await page.getByRole('button', { name: 'Vrati: Lijek A' }).click()
  await showToday(page)
  await card(page).getByRole('checkbox', { name: 'Uzeto: Lijek A, ujutro' }).click()
  await expect(card(page).getByText(/uzeto u/)).toBeVisible()

  await page.goto('#/postavke')
  await row.click()
  await expect(dialog(page).getByRole('button', { name: 'Spremi' })).toBeVisible()
  await expect(dialog(page).getByRole('button', { name: 'Obriši' })).toHaveCount(0)
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await page.getByRole('button', { name: 'Arhiviraj: Lijek A' }).click()
  await expect(page.getByRole('button', { name: 'Vrati: Lijek A' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Obriši: Lijek A' })).toHaveCount(0)
})

test('po potrebi: zapis s vremenom, zadnji put, prošli dan i brisanje', async ({ page }) => {
  // Lijek po rasporedu tih dana nije na redu; onaj po potrebi svejedno je dostupan.
  await addMedication(page, { name: 'Lijek D', parts: ['Ujutro'], days: ['Pon'] })
  await addMedication(page, { name: 'Lijek C' })
  await showToday(page)
  const record = card(page).getByRole('button', { name: 'Zabilježi uzimanje: Lijek C' })
  await expect(card(page)).toContainText('Još nije zabilježeno')
  await page.getByRole('link', { name: 'Prethodni dan' }).click()
  await expect(dayTitle(page)).toHaveText('Srijeda, 13. siječnja')
  await record.click()
  await dialog(page).getByLabel('Vrijeme uzimanja').fill('21:15')
  await dialog(page).getByRole('button', { name: 'Označi uzeto' }).click()
  await expect(dialog(page)).toBeHidden()
  await page.getByRole('button', { name: 'Danas' }).click()
  await expect(card(page)).toContainText('Zadnji put jučer u 21:15')

  await page.clock.fastForward('00:10')
  await record.dblclick()
  await expect(card(page)).toContainText(/Zadnji put danas u 10:0\d/)
  const entry = card(page).getByRole('button', { name: 'Ispravi uzimanje: Lijek C' })
  await expect(entry).toHaveCount(1)
  await entry.click()
  await dialog(page).getByRole('button', { name: 'Ukloni oznaku' }).click()
  await expect(entry).toHaveCount(0)
  await expect(card(page)).toContainText('Zadnji put jučer u 21:15')
})

test('Postavke: provjera unosa, promjena od danas, pauza i arhiva', async ({ page }) => {
  await page.goto('#/postavke')
  await page.getByRole('button', { name: 'Dodaj lijek' }).click()
  await dialog(page).getByLabel('Naziv').fill('Lijek A')
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog(page).getByRole('alert')).toHaveText('Odaberi barem jedno doba dana.')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()

  await addMedication(page, { name: 'Lijek A', parts: ['Ujutro'], days: ['Sri', 'Čet'], start: '2027-01-11' })
  const row = page.getByRole('button', { name: 'Uredi lijek: Lijek A' })
  await expect(row).toContainText('ujutro · sri, čet')
  await row.click()
  await expect(dialog(page).getByLabel('Početak')).toBeDisabled()
  await dialog(page).getByRole('checkbox', { name: 'Ujutro' }).uncheck()
  await dialog(page).getByRole('checkbox', { name: 'Podne', exact: true }).check()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(row).toContainText('podne · sri, čet')
  await showToday(page)
  await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(['Podne'])
  await openDay(page, '#/dan/2027-01-13', 'Srijeda, 13. siječnja')
  await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(['Ujutro'])

  await page.goto('#/postavke')
  await page.getByRole('button', { name: 'Pauziraj: Lijek A' }).click()
  await expect(row).toContainText('Pauzirano')
  await showToday(page)
  await expect(page.getByRole('button', { name: 'Dodaj u Faks' })).toBeVisible()
  await expect(card(page)).toHaveCount(0)
  await page.goto('#/postavke')
  await page.getByRole('button', { name: 'Nastavi: Lijek A' }).click()
  await page.getByRole('button', { name: 'Arhiviraj: Lijek A' }).click()
  await expect(page.getByText('Arhivirani')).toBeVisible()
  await openDay(page, '#/dan/2027-01-13', 'Srijeda, 13. siječnja')
  await expect(card(page)).toContainText('Lijek A')
  await page.goto('#/postavke')
  await page.getByRole('button', { name: 'Vrati: Lijek A' }).click()
  await expect(row).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`izgled: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme })
    await addTask(page, 'Faks', 'Prva obaveza')
    await addTask(page, 'Posao', 'Druga obaveza')
    await addMedication(page, { name: 'Lijek A', amount: '1 tableta', note: 'uz doručak', parts: ['Ujutro', 'Navečer'], times: { Ujutro: '08:00' } })
    await addMedication(page, { name: 'Lijek s nešto duljim nazivom', parts: ['Ujutro', 'Popodne'] })
    await addMedication(page, { name: 'Lijek C', amount: '10 ml' })
    const check = async (name: string) => {
      await page.evaluate(() => document.fonts.ready)
      expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5)), name).toEqual([])
      const path = `test-results/snimke/${info.project.name}-${colorScheme}-${name}.png`
      expect(nonPurplePixels(await page.screenshot({ path, scale: 'css' })), name).toEqual([])
      expect(await layoutProblems(page), name).toEqual({ small: [], overflow: 0 })
    }
    await check('Postavke-lijekovi')
    await page.getByRole('button', { name: 'Uredi lijek: Lijek A' }).click()
    await dialog(page).getByRole('radio', { name: 'Odabrani dani' }).check()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-dijalog-lijek.png`, scale: 'css' })
    expect(await layoutProblems(page)).toEqual({ small: [], overflow: 0 })
    await page.keyboard.press('Escape')

    await showToday(page)
    await card(page).getByRole('checkbox', { name: 'Uzeto: Lijek A, ujutro' }).click()
    await card(page).getByRole('button', { name: 'Zabilježi uzimanje: Lijek C' }).click()
    await expect(card(page)).toContainText(/Zadnji put danas/)
    await expect(card(page)).toContainText(/uzeto u/)
    await check('Dan-lijekovi')
    await card(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-Dan-lijekovi-dolje.png`, scale: 'css' })
    // Kartica nema zamućenja, pa granica od četiri sloja ostaje.
    const blurred = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => {
      const s = getComputedStyle(e)
      return (s.backdropFilter || s.getPropertyValue('-webkit-backdrop-filter') || 'none') !== 'none'
    }).length)
    expect(blurred).toBeLessThanOrEqual(4)
  })
}
