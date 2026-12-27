import { expect, test, type Page } from '@playwright/test'
import { addTask, dayTitle, group, heading, layoutProblems, NOW, openDay, TODAY } from './helpers'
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
  await expect(dayTitle(page)).toHaveText('Četvrtak, 14. siječnja')
  await expect(page.getByRole('button', { name: 'Uredi: Stara, zaostalo' })).toContainText('Zaostalo od 31. 12. 2026.')
  await expect(page.getByRole('button', { name: 'Uredi: Jednom' })).toContainText('Bez datuma')
  await expect(page.getByText('Buduća')).toHaveCount(0)
  await expect(page.getByText('0 od 2 gotovo, zaostalo: 1')).toBeVisible()

  // Dovršena zaostala ostaje danas i na svom danu, a sutra je više nema.
  await page.getByRole('checkbox', { name: 'Gotovo: Stara' }).click()
  await expect(page.getByText('1 od 2 gotovo')).toBeVisible()
  await page.clock.fastForward('24:00:00')
  await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')
  await expect(page.getByRole('button', { name: 'Uredi: Jednom' })).toBeVisible()
  await expect(page.getByText('Stara')).toHaveCount(0)
})

const rows = (page: Page, category: string) =>
  group(page, category).getByRole('listitem').getByRole('button').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!.replace(/^Uredi( događaj)?: /, '')))

test('vrijeme obaveze: brzi unos, uređivanje, uklanjanje i veza s datumom', async ({ page }) => {
  await page.getByRole('button', { name: 'Dodaj u Faks' }).click()
  const time = page.getByLabel('Vrijeme nove obaveze (neobavezno)')
  await page.keyboard.type('Predavanje')
  await time.fill('14:30')
  await page.getByRole('button', { name: 'Ukloni vrijeme' }).click()
  await expect(time).toHaveValue('')
  await time.fill('09:15')
  expect((await layoutProblems(page))).toEqual({ small: [], overflow: 0 })
  await page.getByRole('button', { name: 'Spremi obavezu' }).click()
  const row = page.getByRole('button', { name: 'Uredi: Predavanje' })
  await expect(row).toHaveText('09:15Predavanje')
  // Sljedeća obaveza ne nasljeđuje vrijeme.
  await expect(time).toHaveValue('')
  await page.reload()
  await expect(row).toHaveText('09:15Predavanje')

  const dialog = page.getByRole('dialog', { name: 'Obaveza' })
  const editTime = dialog.getByLabel('Vrijeme')
  await row.click()
  await expect(editTime).toHaveValue('09:15')
  await editTime.fill('10:45')
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await expect(row).toHaveText('10:45Predavanje')
  await row.click()
  await dialog.getByRole('button', { name: 'Bez vremena' }).click()
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await expect(row).toHaveText('Predavanje')

  await row.click()
  await editTime.fill('11:00')
  await dialog.getByRole('button', { name: 'Bez datuma' }).click()
  await expect(editTime).toBeDisabled()
  await expect(editTime).toHaveValue('')
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await expect(row).toHaveText('PredavanjeBez datuma')
  await page.reload()
  await row.click()
  await expect(editTime).toBeDisabled()
  await dialog.getByLabel(/^Datum/).fill('2027-01-14')
  await expect(editTime).toHaveValue('')
})

test('redoslijed po vremenu, a gotova nakon kratke stanke klizne na dno', async ({ page }) => {
  await openDay(page, '#/dan/2027-01-13', 'Srijeda, 13. siječnja')
  await addTask(page, 'Faks', 'Od jučer')
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await addTask(page, 'Faks', 'Bez vremena')
  await addTask(page, 'Faks', 'Popodne', '16:00')
  await addTask(page, 'Faks', 'Ujutro', '08:30')
  await page.evaluate(() => new Promise<void>((resolve) => {
    const open = indexedDB.open('planer-2027')
    open.onsuccess = () => {
      const tx = open.result.transaction(['categories', 'events'], 'readwrite')
      const all = tx.objectStore('categories').getAll()
      all.onsuccess = () => {
        const categoryId = all.result.find((c) => c.name === 'Faks').id
        tx.objectStore('events').put({ id: 'e', title: 'Događaj', date: '2027-01-14', startTime: '12:00', categoryId, excludedDates: [], updatedAt: 1 })
      }
      tx.oncomplete = () => { open.result.close(); resolve() }
    }
  }))
  await page.reload()
  await expect(group(page, 'Faks').getByRole('listitem')).toHaveText([/^Od jučer/, '08:30Ujutro', '12:00Događaj', '16:00Popodne', 'Bez vremena'])
  const x = await group(page, 'Faks').getByText(/^(08:30|12:00|16:00)$/).evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().x)))
  expect(new Set(x).size).toBe(1)

  await page.evaluate(() => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args) {
      ;(window as unknown as { slid: string[] }).slid = [...((window as unknown as { slid?: string[] }).slid ?? []), this.textContent!]
      return animate.apply(this, args)
    }
  })
  // Sat ide u malim koracima, da stanka ne ovisi o brzini računala.
  await page.clock.pauseAt(new Date(NOW.getTime() + 3_600_000))
  const tick = async (title: string) => {
    const checkbox = page.getByRole('checkbox', { name: `Gotovo: ${title}` })
    const before = await checkbox.getAttribute('aria-checked')
    await checkbox.click()
    await expect.poll(async () => {
      await page.clock.runFor(10)
      return checkbox.getAttribute('aria-checked')
    }).not.toBe(before)
  }
  await tick('Ujutro')
  await page.clock.runFor(400)
  await tick('Popodne')
  await page.clock.runFor(300)
  // Dok se označava više zaredom, ništa se ne pomiče.
  expect(await rows(page, 'Faks')).toEqual(['Od jučer, zaostalo', 'Ujutro, 08:30', 'Događaj, 12:00', 'Popodne, 16:00', 'Bez vremena'])
  await page.clock.runFor(400)
  await expect.poll(() => rows(page, 'Faks')).toEqual(['Od jučer, zaostalo', 'Događaj, 12:00', 'Bez vremena', 'Ujutro, 08:30', 'Popodne, 16:00'])
  expect(await page.evaluate(() => (window as unknown as { slid: string[] }).slid)).toContain('08:30Ujutro')

  await tick('Ujutro')
  await page.clock.runFor(1000)
  await expect.poll(() => rows(page, 'Faks')).toEqual(['Od jučer, zaostalo', 'Ujutro, 08:30', 'Događaj, 12:00', 'Bez vremena', 'Popodne, 16:00'])
})

test('obrisana obaveza može se vratiti nekoliko sekundi, i s drugog ekrana', async ({ page }) => {
  await addTask(page, 'Faks', 'Prva', '09:00')
  await addTask(page, 'Faks', 'Druga')
  const dialog = page.getByRole('dialog', { name: 'Obaveza' })
  const undo = page.getByRole('status').getByRole('button', { name: 'Poništi' })
  const remove = async (title: string) => {
    await page.getByRole('button', { name: `Uredi: ${title}` }).click()
    await dialog.getByRole('button', { name: 'Obriši' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Obaveza je obrisana').last()).toBeVisible()
  }
  await remove('Prva')
  expect((await layoutProblems(page)).small).toEqual([])
  await page.getByRole('link', { name: 'Kalendar' }).click()
  await undo.click()
  await expect(page.getByText('Obaveza je obrisana')).toHaveCount(0)
  await page.getByRole('link', { name: 'Početna' }).click()
  await expect(page.getByRole('button', { name: 'Uredi: Prva' })).toHaveText('09:00Prva')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Uredi: Prva' })).toHaveText('09:00Prva')

  await remove('Druga')
  await page.clock.runFor(8000)
  await expect(page.getByText('Obaveza je obrisana')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Uredi: Prva' })).toBeVisible()
  await expect(page.getByText('Druga')).toHaveCount(0)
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

test('povratkom na Početnu sve se vidi u prvom iscrtavanju', async ({ page }) => {
  await addTask(page, 'Faks', 'Odmah vidljiva')
  await page.getByRole('link', { name: 'Kalendar' }).click()
  await expect(heading(page)).toHaveText('Siječanj 2027.')
  // Stanje prvog okvira nakon prijelaza, prije nego baza stigne odgovoriti.
  const first = await page.evaluate((hash) => new Promise<string>((resolve) => {
    new MutationObserver(() => {
      if (document.querySelector('main header time')?.textContent?.startsWith('Četvrtak')) resolve(document.querySelector('main')!.textContent!)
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
  await expect(dayTitle(page)).toHaveText('Četvrtak, 14. siječnja')
  await page.keyboard.press('Enter')
  await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')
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
    await addTask(page, 'Posao', 'Obična obaveza', '14:30')
    await addTask(page, 'Posao', 'Bez vremena')
    await page.reload()
    await expect(page.getByText('1 od 4 gotovo, zaostalo: 1')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    const check = async (name: string) => {
      expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5)), name).toEqual([])
      const path = `test-results/snimke/${info.project.name}-${colorScheme}-${name}.png`
      expect(nonPurplePixels(await page.screenshot({ path, scale: 'css' })), name).toEqual([])
      expect(await layoutProblems(page), name).toEqual({ small: [], overflow: 0 })
    }
    await page.getByRole('button', { name: 'Dodaj u Posao' }).click()
    await page.keyboard.type('Još jedna')
    await page.getByLabel('Vrijeme nove obaveze (neobavezno)').fill('18:00')
    await check('Dan-obaveze')
    await page.getByRole('button', { name: 'Uredi: Obična obaveza' }).click()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-dijalog-obaveza.png`, scale: 'css' })
    expect((await layoutProblems(page)).small).toEqual([])
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Nova kategorija' }).click()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-dijalog-kategorija.png`, scale: 'css' })
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Uredi: Bez vremena' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Obriši' }).click()
    await expect(page.getByText('Obaveza je obrisana')).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-Dan-obrisano.png`, scale: 'css' })
    // Samo poruka: tekst koji ona prekriva ne može se mjeriti.
    const message = (await textContrasts(page)).filter((t) => ['Obaveza je obrisana', 'Poništi'].includes(t.text))
    expect(message.length).toBeGreaterThanOrEqual(2)
    expect(message.filter((t) => !(t.worst >= 4.5))).toEqual([])
    expect(await layoutProblems(page)).toEqual({ small: [], overflow: 0 })
  })
}
