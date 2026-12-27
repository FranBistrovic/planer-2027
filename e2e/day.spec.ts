import { expect, test, type Page } from '@playwright/test'
import { addTask, heading, layoutProblems, NOW, openDay } from './helpers'
import { nonPurplePixels, textContrasts } from './pixels'

const sleep = (page: Page) => page.getByRole('region', { name: 'San', exact: true })
const moon = (page: Page) => page.getByRole('slider', { name: 'Odlazak na spavanje' })
const sun = (page: Page) => page.getByRole('slider', { name: 'Buđenje' })
const water = (page: Page) => page.getByRole('region', { name: 'Tekućina' })
const note = (page: Page) => page.getByRole('textbox', { name: 'Bilješka' })

/** Prikazano je potvrđeno i u bazi. */
const sleepSaved = (page: Page) => expect(sleep(page)).toHaveAttribute('aria-busy', 'false')

const center = async (page: Page, handle: 'moon' | 'sun') => {
  const box = (await (handle === 'moon' ? moon(page) : sun(page)).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
  await openDay(page, '', 'Četvrtak, 14. siječnja')
})

test('san: povlačenje mišem i tipkovnica, sprema se tek nakon pomaka', async ({ page }) => {
  await expect(sleep(page)).toContainText('Još nije upisano')
  await expect(moon(page)).toHaveAttribute('aria-valuetext', 'nije upisano')
  await moon(page).click() // dodir bez pomaka
  await page.reload()
  await expect(sleep(page)).toContainText('Još nije upisano')

  const from = await center(page, 'moon')
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 10, from.y - 8, { steps: 4 })
  await page.mouse.up()
  const bed = await moon(page).getAttribute('aria-valuetext')
  expect(bed).toMatch(/^(23:[1-5][05]|00:[0-3][05])$/)
  await expect(sun(page)).toHaveAttribute('aria-valuetext', '07:00')
  await sleepSaved(page)
  await page.reload()
  await expect(moon(page)).toHaveAttribute('aria-valuetext', bed!)

  await sun(page).focus()
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('PageUp')
  await expect(sun(page)).toHaveAttribute('aria-valuetext', '08:00')
  await expect(page.getByLabel('Točno vrijeme buđenja')).toHaveValue('08:00')
  await sleepSaved(page)
  await page.reload()
  await expect(sun(page)).toHaveAttribute('aria-valuetext', '08:00')
})

test('san: povlačenje dodirom', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium' || info.project.name.includes('laptop'), 'pravi dodir šalje samo Chromium')
  const from = await center(page, 'sun')
  const client = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await touch('touchStart', from.x, from.y)
  for (let i = 1; i <= 5; i++) await touch('touchMove', from.x + 4 * i, from.y + 5 * i)
  await touch('touchEnd')
  await expect(sun(page)).toHaveAttribute('aria-valuetext', /^(08|09):/)
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('san: točan upis, vrijeme izvan luka, jednaka vremena i brisanje', async ({ page }) => {
  const bed = page.getByLabel('Točno vrijeme odlaska na spavanje')
  const wake = page.getByLabel('Točno vrijeme buđenja')
  await bed.fill('23:32')
  await wake.fill('07:00')
  await expect(sleep(page)).toContainText('7 h 28 min')
  await expect(sleep(page)).toContainText('32 min manje od cilja')
  await wake.fill('15:10')
  await wake.blur()
  await expect(sun(page)).toHaveAttribute('aria-valuenow', '1200')
  await sleepSaved(page)
  await page.reload()
  await expect(sleep(page)).toContainText('15 h 38 min')

  await wake.fill('23:32')
  await expect(sleep(page)).toContainText('vremena moraju biti različita')
  await page.reload()
  await expect(sleep(page)).toContainText('15 h 38 min')

  // Brisanje kroz birač vremena može se poništiti jednako kao i gumbom.
  await wake.fill('')
  await wake.blur()
  await expect(sleep(page)).toContainText('Još nije upisano')
  await sleep(page).getByRole('button', { name: 'Poništi brisanje' }).click()
  await expect(sleep(page)).toContainText('15 h 38 min')
})

test('san: početni položaji nisu podaci, brisanje se može poništiti', async ({ page }) => {
  const stored = () => page.evaluate(() => new Promise<unknown[]>((resolve) => {
    const open = indexedDB.open('planer-2027')
    open.onsuccess = () => {
      const all = open.result.transaction('sleep').objectStore('sleep').getAll()
      all.onsuccess = () => { open.result.close(); resolve(all.result) }
    }
  }))
  const remove = sleep(page).getByRole('button', { name: 'Obriši unos' })
  const undo = sleep(page).getByRole('button', { name: 'Poništi brisanje' })
  await expect(sleep(page)).toContainText('23:00 i 07:00 samo su početni položaji.')
  await expect(sleep(page).getByText('Upiši', { exact: true })).toHaveCount(2)
  await expect(remove).toHaveCount(0)
  await expect(undo).toHaveCount(0)
  expect(await stored()).toEqual([])

  await page.getByLabel('Točno vrijeme odlaska na spavanje').fill('23:40')
  await page.getByLabel('Točno vrijeme odlaska na spavanje').blur()
  await expect(sleep(page)).toContainText('7 h 20 min')
  await expect(sleep(page)).not.toContainText('početni položaji')
  await remove.press('Enter')
  await expect(sleep(page)).toContainText('Još nije upisano')
  await expect(undo).toBeFocused()
  await page.screenshot({ path: `test-results/snimke/${test.info().project.name}-san-obrisan.png`, scale: 'css' })
  expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5))).toEqual([])
  expect(await layoutProblems(page)).toEqual({ small: [], overflow: 0 })
  await expect.poll(stored).toEqual([])

  await undo.click()
  await expect(sleep(page)).toContainText('7 h 20 min')
  await expect(remove).toBeVisible()
  await expect.poll(stored).toMatchObject([{ date: '2027-01-14', bedTime: '23:40', wakeTime: '07:00' }])
  await page.reload()
  await expect(sleep(page)).toContainText('7 h 20 min')

  // Obrisano ostaje obrisano, a novi unos nema što poništiti.
  await remove.click()
  await expect(undo).toBeVisible()
  await expect.poll(stored).toEqual([])
  await page.reload()
  await expect(sleep(page)).toContainText('Još nije upisano')
  await expect(undo).toHaveCount(0)
})

test('tekućina: dodavanje, drugi iznos i poništavanje', async ({ page }) => {
  await expect(water(page).getByRole('button', { name: 'Poništi' })).toBeDisabled()
  for (const ml of [200, 300, 500]) await water(page).getByRole('button', { name: `Dodaj ${ml} ml` }).click()
  await expect(water(page)).toContainText('1.000 / 2.000 ml')
  await water(page).getByRole('button', { name: 'Drugi iznos' }).click()
  await page.getByLabel('Količina u ml').fill('125')
  await page.keyboard.press('Enter')
  await expect(water(page)).toContainText('1.125 / 2.000 ml')
  await page.reload()
  await water(page).getByRole('button', { name: 'Poništi 125' }).click()
  await water(page).getByRole('button', { name: 'Poništi 500' }).click()
  await expect(water(page)).toContainText('500 / 2.000 ml')
  await page.reload()
  await expect(water(page)).toContainText('500 / 2.000 ml')
})

test('treninzi: dodavanje, izmjena i brisanje', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Upiši vrstu i trajanje treninga' }).click()
  await dialog.getByRole('radio', { name: 'Trčanje' }).check()
  await dialog.getByLabel('Drugo trajanje u minutama').pressSequentially('300')
  await dialog.getByRole('radio', { name: 'Snažno' }).check()
  await dialog.getByLabel('Bilješka').fill('uz rijeku')
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  const row = page.getByRole('button', { name: 'Trčanje 300 min, snažno, uz rijeku' })
  await expect(row).toBeVisible()
  await page.reload()
  await row.click()
  await dialog.getByRole('radio', { name: '60 min' }).check()
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await page.getByRole('button', { name: 'Trčanje 60 min' }).click()
  await dialog.getByRole('button', { name: 'Obriši' }).click()
  await dialog.getByRole('button', { name: 'Potvrdi brisanje' }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Upiši vrstu i trajanje treninga' })).toBeVisible()
})

test('bilješka se sprema sama i odvojena je po danima', async ({ page }) => {
  await note(page).fill('Današnja misao')
  await page.getByRole('link', { name: 'Prethodni dan' }).click()
  await expect(heading(page)).toHaveText('Srijeda, 13. siječnja')
  await expect(note(page)).toHaveValue('')
  await note(page).fill('Jučerašnja')
  await page.getByRole('link', { name: 'Tjedan', exact: true }).click()
  await page.getByRole('link', { name: 'Dan', exact: true }).click()
  await expect(note(page)).toHaveValue('Današnja misao')
  await page.goto('#/dan/2027-01-13')
  await expect(note(page)).toHaveValue('Jučerašnja')
  await page.reload()
  await expect(note(page)).toHaveValue('Jučerašnja')
})

test('bilješka preživi naglo zatvaranje prije upisa u bazu', async ({ page, context }) => {
  // Baza u prvoj kartici više ne prihvaća upis, kao da je aplikacija ugašena usred njega.
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('prekid', 'AbortError') } })
  await note(page).pressSequentially('Nemoj me izgubiti')
  await page.close()

  const reopened = await context.newPage()
  await reopened.clock.install({ time: NOW })
  await openDay(reopened, '', 'Četvrtak, 14. siječnja')
  await expect(note(reopened)).toHaveValue('Nemoj me izgubiti')
  await expect.poll(() => reopened.evaluate(() => Object.keys(localStorage).length)).toBe(0)
  await reopened.reload()
  await expect(note(reopened)).toHaveValue('Nemoj me izgubiti')
})

test('sve se može upisati za prošli dan, a drugi dani ostaju prazni', async ({ page }) => {
  await openDay(page, '#/dan/2026-12-31', 'Četvrtak, 31. prosinca')
  await addTask(page, 'Posao', 'Stara')
  await page.getByLabel('Točno vrijeme buđenja').fill('09:00')
  await sleepSaved(page)
  await water(page).getByRole('button', { name: 'Dodaj 300 ml' }).click()
  await page.getByRole('button', { name: 'Dodaj trening' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await note(page).fill('Kraj godine')
  await expect(water(page)).toContainText('300 / 2.000 ml')
  await page.getByRole('link', { name: 'Sljedeći dan' }).click()
  await expect(heading(page)).toHaveText('Petak, 1. siječnja')
  await expect(sleep(page)).toContainText('Još nije upisano')
  await expect(water(page).getByRole('button', { name: 'Poništi' })).toBeDisabled()
  await expect(note(page)).toHaveValue('')
  await expect(page.getByText('Odaberi kategoriju i upiši prvu obavezu')).toBeVisible()

  await openDay(page, '#/dan/2026-12-31', 'Četvrtak, 31. prosinca')
  await page.reload()
  await expect(sleep(page)).toContainText('10 h')
  await expect(water(page)).toContainText('300 / 2.000 ml')
  await expect(page.getByRole('button', { name: 'Pilates 45 min, umjereno' })).toBeVisible()
  await expect(note(page)).toHaveValue('Kraj godine')
  await expect(page.getByRole('button', { name: 'Uredi: Stara' })).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`popunjen dan: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme })
    await addTask(page, 'Faks', 'Prva obaveza')
    await addTask(page, 'Posao', 'Druga obaveza')
    await page.getByLabel('Točno vrijeme odlaska na spavanje').fill('23:30')
    await sleepSaved(page)
    for (const ml of [500, 500, 300]) await water(page).getByRole('button', { name: `Dodaj ${ml} ml` }).click()
    await page.getByRole('button', { name: 'Dodaj trening' }).click()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-dijalog-trening.png`, scale: 'css' })
    expect((await layoutProblems(page)).small).toEqual([])
    await page.getByRole('dialog').getByRole('button', { name: 'Spremi' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await note(page).fill('Kratka bilješka o danu, dovoljno duga da prijeđe u drugi red.')
    await expect(water(page)).toContainText('1.300 / 2.000 ml')
    await page.reload()
    await expect(note(page)).toHaveValue(/Kratka/)
    await page.evaluate(() => document.fonts.ready)
    expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5))).toEqual([])
    const path = `test-results/snimke/${info.project.name}-${colorScheme}-Dan-popunjen.png`
    expect(nonPurplePixels(await page.screenshot({ path, scale: 'css' }))).toEqual([])
    expect(await layoutProblems(page)).toEqual({ small: [], overflow: 0 })

    // Najdulji tekst u prozorčiću ostaje čitljiv i u jednom retku.
    await page.getByLabel('Točno vrijeme buđenja').fill('10:05')
    await page.getByLabel('Točno vrijeme buđenja').blur()
    await sleepSaved(page)
    await expect(sleep(page)).toContainText('2 h 35 min više od cilja')
    expect((await sleep(page).getByText('10 h 35 min').boundingBox())!.height).toBeLessThan(45)
    expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5))).toEqual([])
  })
}
