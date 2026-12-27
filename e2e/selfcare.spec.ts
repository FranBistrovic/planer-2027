import { expect, test, type Page } from '@playwright/test'
import { addTask, dayTitle, heading, layoutProblems, NOW, openDay, TODAY } from './helpers'
import { nonPurplePixels, orchardBoxes, textContrasts } from './pixels'

const TITLE = 'Četvrtak, 14. siječnja'
const SELF_CARE = '#/self-care/2027-01-14'
const steps = (page: Page) => page.getByRole('region', { name: 'Koraci' })
const mood = (page: Page) => page.getByRole('region', { name: 'Raspoloženje' })
const water = (page: Page) => page.getByRole('region', { name: 'Tekućina' })
const sentence = (page: Page) => page.getByLabel('Rečenica uz raspoloženje')
const dialog = (page: Page) => page.getByRole('dialog')
const undo = (page: Page) => page.getByRole('status').getByRole('button', { name: 'Poništi' })

const openSelfCare = async (page: Page) => {
  await page.getByRole('link', { name: 'Self care' }).click()
  await expect(heading(page)).toHaveText('Self care')
}

const stored = (page: Page, table: string) => page.evaluate((table) => new Promise<unknown[]>((resolve) => {
  const open = indexedDB.open('planer-2027')
  open.onsuccess = () => {
    const all = open.result.transaction(table).objectStore(table).getAll()
    all.onsuccess = () => { open.result.close(); resolve(all.result) }
  }
}), table)

async function typeSteps(page: Page, count: string) {
  await steps(page).getByRole('button', { name: /^(Upiši|Ispravi) korake$/ }).click()
  await dialog(page).getByLabel('Ukupan broj koraka za dan').fill(count)
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
}

/** Međuspremnik sa zadanim tekstom; `null` znači da čitanje nije dopušteno. */
const clipboard = (page: Page, text: string | null) => page.evaluate((text) => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      readText: async () => {
        if (text === null) throw new DOMException('', 'NotAllowedError')
        return text
      },
    },
  })
}, text)

test.beforeEach(async ({ page }) => { await page.clock.install({ time: NOW }) })

test('pozdrav prema dobu dana, a drugi dan ima datum kao naslov', async ({ page }) => {
  for (const [time, text] of [['07:00', 'Dobro jutro'], ['13:00', 'Dobar dan'], ['20:00', 'Dobra večer'], ['23:30', 'Dobra večer']]) {
    await page.clock.setSystemTime(new Date(`2027-01-14T${time}:00+01:00`))
    await page.goto('about:blank')
    await openDay(page, '', TITLE)
    await expect(heading(page)).toHaveText(text)
  }
  const tall = (await page.locator('main header').boundingBox())!.height
  await page.getByRole('group', { name: 'Dani u tjednu' }).getByRole('link', { name: 'Ponedjeljak, 11. siječnja' }).click()
  await expect(heading(page)).toHaveText('Ponedjeljak, 11. siječnja')
  await expect(page.getByText(/Dobro jutro|Dobar dan|Dobra večer/)).toHaveCount(0)
  expect((await page.locator('main header').boundingBox())!.height).toBeLessThan(tall)
})

test('traka tjedna preko granice godine', async ({ page }) => {
  await openDay(page, '#/dan/2026-12-31', 'Četvrtak, 31. prosinca')
  const week = page.getByRole('group', { name: 'Dani u tjednu' })
  await expect(week.getByRole('link')).toHaveText(['pon28', 'uto29', 'sri30', 'čet31', 'pet1', 'sub2', 'ned3'])
  await week.getByRole('link', { name: 'Petak, 1. siječnja' }).click()
  await expect(dayTitle(page)).toHaveText('Petak, 1. siječnja')
  await expect(page).toHaveURL(/#\/dan\/2027-01-01$/)
  await expect(week.locator('[aria-current=date]')).toHaveText('pet1')
  await page.getByRole('button', { name: 'Danas' }).click()
  await expect(week.getByRole('link', { name: `${TITLE}, danas` })).toHaveAttribute('aria-current', 'date')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`traka tjedna: ime iznad broja, danas i odabrani dan: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme })
    await openDay(page, '#/dan/2027-01-12', 'Utorak, 12. siječnja')
    const week = page.getByRole('group', { name: 'Dani u tjednu' })
    const days = await week.getByRole('link').evaluateAll((links) => links.map((link) => {
      const box = link.getBoundingClientRect()
      const [name, number] = [...link.children].map((e) => e.getBoundingClientRect())
      const off = (r: DOMRect) => Math.abs(r.x + r.width / 2 - box.x - box.width / 2)
      return { stacked: name.bottom <= number.top, centered: off(name) < 1 && off(number) < 1, touch: Math.min(box.width, box.height) >= 44 }
    }))
    expect(days).toEqual(Array(7).fill({ stacked: true, centered: true, touch: true }))
    expect((await week.boundingBox())!.height).toBeLessThanOrEqual(64)

    const look = (name: string) => week.getByRole('link', { name }).evaluate((e) => {
      const { backgroundColor, boxShadow } = getComputedStyle(e)
      return `${backgroundColor} ${boxShadow}`
    })
    const looks = [await look('Utorak'), await look('danas'), await look('Petak')]
    expect(new Set(looks).size).toBe(3)
    expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5))).toEqual([])
    await week.screenshot({ path: `test-results/snimke/${info.project.name}-${colorScheme}-traka.png` })

    // Dodir uz sam rub polja, izvan teksta.
    await week.getByRole('link', { name: 'Petak' }).click({ position: { x: 4, y: 27 } })
    await expect(dayTitle(page)).toHaveText('Petak, 15. siječnja')
  })
}

test('unos na Početnoj vidi se u Self careu i obrnuto, bez drugog zapisa', async ({ page }) => {
  await openDay(page, '', TITLE)
  await water(page).getByRole('button', { name: 'Dodaj 500 ml' }).click()
  await typeSteps(page, '4200')
  await mood(page).getByRole('radio', { name: 'Dobro' }).check()
  await sentence(page).fill('Lijepa šetnja')
  await page.getByLabel('Točno vrijeme buđenja').fill('08:00')
  await page.getByLabel('Točno vrijeme buđenja').blur()

  await openSelfCare(page)
  await expect(water(page)).toContainText('500 / 2.000 ml')
  await expect(steps(page)).toContainText('4.200 / 10.000')
  await expect(mood(page).getByRole('radio', { name: 'Dobro' })).toBeChecked()
  await expect(sentence(page)).toHaveValue('Lijepa šetnja')
  await expect(page.getByRole('region', { name: 'San', exact: true })).toContainText('9 h')

  await water(page).getByRole('button', { name: 'Dodaj 300 ml' }).click()
  await typeSteps(page, '10000')
  await mood(page).getByRole('radio', { name: 'Odlično' }).check()
  await page.getByRole('button', { name: 'Dodaj trening' }).click()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog(page)).toHaveCount(0)

  await page.getByRole('link', { name: 'Početna' }).click()
  await expect(water(page)).toContainText('800 / 2.000 ml')
  await expect(steps(page)).toContainText('10.000 / 10.000')
  await expect(mood(page).getByRole('radio', { name: 'Odlično' })).toBeChecked()
  await expect(sentence(page)).toHaveValue('Lijepa šetnja')
  await expect(page.getByRole('button', { name: 'Pilates 45 min, umjereno' })).toBeVisible()
  expect(await stored(page, 'steps')).toMatchObject([{ date: '2027-01-14', count: 10_000 }])
  expect(await stored(page, 'moods')).toMatchObject([{ date: '2027-01-14', score: 5, text: 'Lijepa šetnja' }])
  expect(await stored(page, 'sleep')).toHaveLength(1)
})

test('raspoloženje: promjena, uklanjanje s poništavanjem i odvojeni dani', async ({ page }) => {
  await openDay(page, '', TITLE)
  await expect(mood(page)).toContainText('Kako si danas?')
  await expect(mood(page).getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(sentence(page)).toHaveCount(0)
  await mood(page).getByRole('radio', { name: 'Slabo' }).check()
  await sentence(page).pressSequentially('Umor ')
  await sentence(page).press('Enter')
  await mood(page).getByRole('radio', { name: 'Onako' }).check()
  // Izbor se vidi odmah, a osvježiti treba tek kad je i spremljen.
  await expect.poll(() => stored(page, 'moods')).toMatchObject([{ score: 3, text: 'Umor ' }])
  await page.reload()
  await expect(mood(page).getByRole('radio', { name: 'Onako' })).toBeChecked()
  await expect(sentence(page)).toHaveValue('Umor ')

  await mood(page).getByRole('button', { name: 'Ukloni' }).click()
  await expect(mood(page).getByRole('radio', { checked: true })).toHaveCount(0)
  expect(await stored(page, 'moods')).toEqual([])
  await undo(page).click()
  await expect(mood(page).getByRole('radio', { name: 'Onako' })).toBeChecked()
  await expect(sentence(page)).toHaveValue('Umor ')

  await page.getByRole('link', { name: 'Prethodni dan' }).click()
  await expect(mood(page)).toContainText('Kako je bilo taj dan?')
  await expect(mood(page).getByRole('radio', { checked: true })).toHaveCount(0)
})

test('koraci: ručni upis, ispravak, granica i uklanjanje', async ({ page }) => {
  await openDay(page, SELF_CARE.replace('self-care', 'dan'), TITLE)
  await expect(steps(page)).toContainText('cilj 10.000')
  await typeSteps(page, '100001')
  await expect(dialog(page)).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  expect(await stored(page, 'steps')).toEqual([])
  await typeSteps(page, '0')
  await expect(steps(page)).toContainText('0 / 10.000')
  await typeSteps(page, '7350')
  await expect(steps(page)).toContainText('7.350 / 10.000')
  await steps(page).getByRole('button', { name: 'Ispravi korake' }).click()
  await dialog(page).getByRole('button', { name: 'Ukloni' }).click()
  await expect(steps(page)).toContainText('Upiši ukupan broj za dan')
  await undo(page).click()
  await expect(steps(page)).toContainText('7.350 / 10.000')
})

test('"Zalijepi" prihvaća samo broj i ništa ne sprema bez potvrde', async ({ page }) => {
  await openDay(page, TODAY, TITLE)
  const paste = steps(page).getByRole('button', { name: 'Zalijepi broj koraka' })

  for (const text of ['10432 koraka', '10.5', '-5', '', '100001']) {
    await clipboard(page, text)
    await paste.click()
    await expect(page.getByText('U međuspremniku nije samo broj koraka. Ništa nije spremljeno.')).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    await page.clock.runFor(4000)
  }
  await clipboard(page, null)
  await paste.click()
  await expect(page.getByText('Lijepljenje nije dopušteno. Broj možeš upisati ručno.')).toBeVisible()
  expect(await stored(page, 'steps')).toEqual([])

  await clipboard(page, ' 10.432 ')
  await paste.click()
  await expect(dialog(page)).toContainText('10.432')
  await expect(dialog(page)).toContainText(TITLE)
  await expect(dialog(page)).not.toContainText('Zamjenjuje')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await expect(dialog(page)).toHaveCount(0)
  expect(await stored(page, 'steps')).toEqual([])
  await paste.click()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(steps(page)).toContainText('10.432 / 10.000')

  await clipboard(page, '9 100')
  await paste.click()
  await expect(dialog(page)).toContainText('Zamjenjuje dosadašnji broj: 10.432')
  await page.keyboard.press('Escape')
  await expect(steps(page)).toContainText('10.432 / 10.000')
  await paste.click()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(steps(page)).toContainText('9.100 / 10.000')
  expect(await stored(page, 'steps')).toHaveLength(1)
})

test('"Uredi lijekove" radi i bez ijednog lijeka', async ({ page }) => {
  await page.goto(SELF_CARE)
  const card = page.getByRole('region', { name: 'Lijekovi' })
  await expect(card).toContainText('Još nema dodanih lijekova.')
  await card.getByRole('link', { name: 'Uredi lijekove' }).click()
  await expect(heading(page)).toHaveText('Postavke')
  await expect(page.getByRole('heading', { name: 'Lijekovi' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Dodaj lijek' })).toBeInViewport()
  await page.getByRole('button', { name: 'Dodaj lijek' }).click()
  await dialog(page).getByLabel('Naziv').fill('Lijek A')
  await dialog(page).getByRole('checkbox', { name: 'Ujutro' }).check()
  await dialog(page).getByRole('button', { name: 'Spremi' }).click()
  await expect(page.getByRole('button', { name: 'Uredi lijek: Lijek A' })).toBeVisible()

  await openSelfCare(page)
  await card.getByRole('checkbox', { name: 'Uzeto: Lijek A, ujutro' }).click()
  await expect(card).toContainText('uzeto u')
  await page.getByRole('link', { name: 'Početna' }).click()
  await expect(card).toContainText('uzeto u')
  // Dan prije početka lijeka nema rasporeda, ali lijekovi postoje.
  await page.goto('#/self-care/2027-01-10')
  await expect(card).toContainText('Za ovaj dan nema lijekova u rasporedu.')
})

test('Self care prati ponoć, ali ne usred pisanja', async ({ page }) => {
  await page.goto('#/self-care')
  await expect(page).toHaveURL(new RegExp(`${SELF_CARE}$`))
  await mood(page).getByRole('radio', { name: 'Dobro' }).check()
  await sentence(page).pressSequentially('Još pišem')
  await page.clock.fastForward('14:01:00')
  await expect(page.getByText('Četvrtak, 14. siječnja')).toBeVisible()
  await sentence(page).press('Enter')
  await expect(page.getByText('Petak, 15. siječnja, danas')).toBeVisible()
  expect(await stored(page, 'moods')).toMatchObject([{ date: '2027-01-14', text: 'Još pišem' }])
})

for (const [width, height] of [[820, 1180], [1180, 820], [744, 1133], [1133, 744]]) {
  test(`bez pomicanja vide se cijela traka i prva obaveza: ${width}x${height}`, async ({ page }, info) => {
    test.skip(info.project.name.includes('landscape') || info.project.name.includes('laptop'), 'veličinu zadaje sam test')
    await page.setViewportSize({ width, height })
    await page.goto('#/postavke')
    await page.getByRole('textbox', { name: 'Ime za pozdrav' }).fill('Duže Probno Ime')
    await page.keyboard.press('Enter')
    await expect(page.getByText('Ime je spremljeno')).toBeVisible()
    await openDay(page, TODAY, TITLE)
    await expect(heading(page)).toHaveText('Dobar dan, Duže Probno Ime')
    await addTask(page, 'Faks', 'Prva obaveza')
    await addTask(page, 'Posao', 'Druga obaveza')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const links = page.getByRole('navigation').getByRole('link')
    await expect(links).toHaveCount(8)
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 })
    for (const title of ['Prva obaveza', 'Druga obaveza']) {
      await expect(page.getByRole('button', { name: `Uredi: ${title}` })).toBeInViewport({ ratio: 1 })
    }
    expect(await layoutProblems(page)).toEqual({ small: [], overflow: 0 })
    await page.screenshot({ path: `test-results/snimke/${info.project.name}-${width}-Pocetna.png`, scale: 'css' })
    await page.goto(SELF_CARE)
    await expect(steps(page)).toBeVisible()
    expect(await layoutProblems(page)).toEqual({ small: [], overflow: 0 })
  })
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`izgled popunjenog dana: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme })
    await openDay(page, TODAY, TITLE)
    await addTask(page, 'Faks', 'Prva obaveza')
    await typeSteps(page, '6400')
    await mood(page).getByRole('radio', { name: 'Dobro' }).check()
    await sentence(page).fill('Lijepa šetnja nakon predavanja.')
    await sentence(page).blur()
    await expect(steps(page)).toContainText('6.400')
    await page.evaluate(() => document.fonts.ready)
    const check = async (name: string) => {
      expect((await textContrasts(page)).filter((t) => !(t.worst >= 4.5)), name).toEqual([])
      const path = `test-results/snimke/${info.project.name}-${colorScheme}-${name}.png`
      expect(nonPurplePixels(await page.screenshot({ path, scale: 'css', fullPage: true }), await orchardBoxes(page)), name).toEqual([])
      expect(await layoutProblems(page), name).toEqual({ small: [], overflow: 0 })
      const blurred = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => {
        const s = getComputedStyle(e)
        return (s.backdropFilter || s.getPropertyValue('-webkit-backdrop-filter') || 'none') !== 'none'
      }).length)
      expect(blurred, name).toBeLessThanOrEqual(4)
    }
    for (const [hour, name] of [['08', 'jutro'], ['13', 'dan'], ['20', 'vecer']]) {
      await page.clock.setSystemTime(new Date(`2027-01-14T${hour}:00:00+01:00`))
      await page.reload()
      await expect(steps(page)).toContainText('6.400')
      await check(`Pocetna-${name}`)
    }
    await openSelfCare(page)
    await expect(steps(page)).toContainText('6.400')
    await check('Self-care-popunjen')
  })
}
