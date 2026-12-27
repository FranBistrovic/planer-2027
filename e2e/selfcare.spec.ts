import { expect, test, type Page } from '@playwright/test'
import { heading, NOW, openDay, read, TODAY } from './helpers'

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

test('pozdrav danas, a drugi dan ima datum kao naslov', async ({ page }) => {
  await openDay(page, '', TITLE)
  await expect(heading(page)).toHaveText('Dobar dan')
  const tall = (await page.locator('main header').boundingBox())!.height
  await page.getByRole('group', { name: 'Dani u tjednu' }).getByRole('link', { name: 'Ponedjeljak, 11. siječnja' }).click()
  await expect(heading(page)).toHaveText('Ponedjeljak, 11. siječnja')
  await expect(page.getByText(/Dobro jutro|Dobar dan|Dobra večer/)).toHaveCount(0)
  expect((await page.locator('main header').boundingBox())!.height).toBeLessThan(tall)
  await expect(page.locator('.hero-orb')).toHaveCount(0)
})

test('sunce se pomiče svake minute, a pola sata nakon zalaska je večer', async ({ page }) => {
  await openDay(page, '', TITLE)
  const orb = page.locator('.hero-orb')
  await expect(orb).toHaveAttribute('data-body', 'sun')
  const left = () => orb.evaluate((e) => parseFloat((e as unknown as HTMLElement).style.left))
  const before = await left()
  await page.clock.runFor(90_000)
  expect(await left()).toBeGreaterThan(before)
  // Zalazak je oko 16:36.
  for (const [time, body, title] of [['16:30', 'sun', 'Dobar dan'], ['17:00', 'moon', 'Dobar dan'], ['17:10', 'moon', 'Dobra večer']]) {
    await page.clock.setSystemTime(new Date(`2027-01-14T${time}:00+01:00`))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(orb).toHaveAttribute('data-body', body)
    await expect(heading(page)).toHaveText(title)
  }
  await expect(page.locator('.hero-sky')).toHaveAttribute('aria-hidden', 'true')
})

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
  expect(await read(page, 'steps')).toMatchObject([{ date: '2027-01-14', count: 10_000 }])
  expect(await read(page, 'moods')).toMatchObject([{ date: '2027-01-14', score: 5, text: 'Lijepa šetnja' }])
  expect(await read(page, 'sleep')).toHaveLength(1)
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
  await expect.poll(() => read(page, 'moods')).toMatchObject([{ score: 3, text: 'Umor ' }])
  await page.reload()
  await expect(mood(page).getByRole('radio', { name: 'Onako' })).toBeChecked()
  await expect(sentence(page)).toHaveValue('Umor ')

  await mood(page).getByRole('button', { name: 'Ukloni' }).click()
  await expect(mood(page).getByRole('radio', { checked: true })).toHaveCount(0)
  expect(await read(page, 'moods')).toEqual([])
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
  expect(await read(page, 'steps')).toEqual([])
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

  // Sve oblike broja i teksta provjerava jedinični test.
  for (const text of ['10432 koraka', '']) {
    await clipboard(page, text)
    await paste.click()
    await expect(page.getByText('U međuspremniku nije samo broj koraka. Ništa nije spremljeno.')).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    await page.clock.runFor(4000)
  }
  await clipboard(page, null)
  await paste.click()
  await expect(page.getByText('Lijepljenje nije dopušteno. Broj možeš upisati ručno.')).toBeVisible()
  expect(await read(page, 'steps')).toEqual([])

  await clipboard(page, ' 10.432 ')
  await paste.click()
  await expect(dialog(page)).toContainText('10.432')
  await expect(dialog(page)).toContainText(TITLE)
  await expect(dialog(page)).not.toContainText('Zamjenjuje')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await expect(dialog(page)).toHaveCount(0)
  expect(await read(page, 'steps')).toEqual([])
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
  expect(await read(page, 'steps')).toHaveLength(1)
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
  expect(await read(page, 'moods')).toMatchObject([{ date: '2027-01-14', text: 'Još pišem' }])
})
