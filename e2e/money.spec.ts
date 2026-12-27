import { expect, test, type Page } from '@playwright/test'
import { NOW, put, read, seed } from './helpers'
import { FULL } from './look'

const dialog = (page: Page) => page.getByRole('dialog')
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const undo = (page: Page) => page.getByRole('button', { name: 'Poništi', exact: true }).last()
const save = (page: Page) => dialog(page).getByRole('button', { name: 'Spremi' }).click()
const amount = (page: Page) => dialog(page).getByLabel('Iznos u eurima')

test.beforeEach(async ({ page }) => { await page.clock.install({ time: NOW }) })

test('trošak u tri dodira uz upis iznosa, uređivanje i brisanje', async ({ page }) => {
  await page.goto('#/novac')
  // 1. dodir: tipkovnica je odmah u iznosu.
  await button(page, 'Dodaj trošak').click()
  await expect(amount(page)).toBeFocused()
  await page.keyboard.type('12,50')
  await dialog(page).getByRole('radio', { name: 'Hrana' }).check() // 2. dodir
  await expect(amount(page)).not.toBeFocused()
  await save(page) // 3. dodir
  await expect(dialog(page)).toBeHidden()
  await expect(region(page, 'Pregled mjeseca')).toContainText('Preostalo−12,50 €')
  expect(await read(page, 'moneyEntries')).toMatchObject([{ kind: 'expense', amountCents: 1250, date: '2027-01-14' }])

  await button(page, 'Uredi trošak: Hrana, −12,50 €').click()
  await amount(page).fill('12,505')
  await save(page)
  await expect(dialog(page).getByRole('alert')).toContainText('najviše dvije decimale')
  await expect(amount(page)).toBeFocused()
  await amount(page).fill('1.234,56')
  await dialog(page).getByRole('radio', { name: 'Prihod', exact: true }).check()
  await expect(dialog(page).getByRole('heading', { level: 2 })).toHaveText('Uredi prihod')
  await save(page)
  await expect(dialog(page).getByRole('alert')).toHaveText('Odaberi kategoriju.')
  await dialog(page).getByRole('radio', { name: 'Plaća' }).check()
  await dialog(page).getByLabel('Bilješka (neobavezno)').fill('Siječanj')
  await save(page)
  await button(page, 'Uredi prihod: Plaća, Siječanj, +1.234,56 €').click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await expect(page.getByRole('heading', { name: 'Ovdje počinje pregled mjeseca' })).toBeVisible()
  await undo(page).click()
  await expect(button(page, 'Uredi prihod: Plaća, Siječanj, +1.234,56 €')).toBeVisible()
})

test('mjeseci: rub, minus, prazan i skok na mjesec unosa', async ({ page }) => {
  await seed(page, {})
  await put(page, { moneyEntries: FULL.moneyEntries })
  await page.goto('#/novac')
  const overview = region(page, 'Pregled mjeseca')
  await expect(overview).toContainText('Siječanj 2027.')
  await expect(overview).toContainText('Primljeno+710,00 €Potrošeno−505,46 €')
  await expect(region(page, 'Na što').getByRole('listitem').first()).toContainText('Stan i računi298,90 €59 %')

  await page.getByRole('link', { name: 'Prethodni mjesec' }).click()
  await expect(overview).toContainText('Prosinac 2026.')
  await expect(overview).toContainText('Preostalo−79,45 €Primljeno+620,00 €Potrošeno−699,45 €')
  await expect(region(page, 'Unosi')).toContainText('Četvrtak, 31. prosinca')
  await page.getByRole('link', { name: 'Ovaj mjesec' }).click()
  await expect(overview).toContainText('Siječanj 2027.')
  await page.getByRole('link', { name: 'Sljedeći mjesec' }).click()
  await expect(overview).toContainText('Veljača 2027.Ovaj mjesecPreostalo0,00 €')

  await page.getByRole('button', { name: /Mjesec još nema unosa/ }).click()
  await expect(dialog(page).getByLabel('Datum')).toHaveValue('2027-01-14')
  await amount(page).fill('1')
  await dialog(page).getByRole('radio', { name: 'Ostalo' }).check()
  await save(page)
  await expect(overview).toContainText('Siječanj 2027.')
  await expect(button(page, 'Uredi trošak: Ostalo, −1,00 €')).toBeVisible()
})

test('kategorija s unosima briše se samo uz zamjensku', async ({ page }) => {
  await seed(page, {})
  await put(page, { moneyEntries: FULL.moneyEntries })
  await page.goto('#/novac')
  const spending = region(page, 'Na što')
  await spending.getByRole('button', { name: 'Kategorije' }).click()
  await dialog(page).getByRole('button', { name: 'Nova kategorija, troškovi' }).click()
  await dialog(page).getByLabel('Naziv').fill('Vlastita')
  await dialog(page).getByRole('button', { name: 'Stvori' }).click()
  await expect(dialog(page).getByRole('button', { name: 'Uredi kategoriju: Vlastita' })).toBeVisible()

  await dialog(page).getByRole('button', { name: 'Uredi kategoriju: Hrana' }).click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await expect(dialog(page)).toContainText('Broj unosa: 5.')
  await dialog(page).getByRole('button', { name: 'Premjesti i obriši' }).click()
  await expect(dialog(page).getByRole('alert')).toHaveText('Odaberi zamjensku kategoriju.')
  await dialog(page).getByRole('radio', { name: 'Vlastita' }).check()
  await dialog(page).getByRole('button', { name: 'Premjesti i obriši' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(spending).toContainText('Vlastita87,72 €')
  await expect(spending).not.toContainText('Hrana')
  await undo(page).click()
  await expect(spending).toContainText('Hrana87,72 €')
  await expect(spending).not.toContainText('Vlastita')
})

test('stanje na računu: upis, novi trošak, budući prihod, usklađivanje i uklanjanje', async ({ page }) => {
  await seed(page, {})
  await put(page, {
    moneyEntries: [
      { kind: 'expense', category: 'Hrana', amountCents: 5000, date: '2027-01-10' },
      { kind: 'income', category: 'Plaća', amountCents: 10_000, date: '2027-01-15' },
    ],
  })
  await page.goto('#/novac')
  const account = page.getByRole('button', { name: /^Na računu/ })
  const balance = dialog(page).getByLabel('Stanje računa u eurima')
  await button(page, 'Upiši stanje računa').click()
  await expect(balance).toBeFocused()
  await page.keyboard.type('1.234,56')
  await save(page)
  await expect(account).toContainText('1.234,56 €')
  await expect(region(page, 'Pregled mjeseca')).toContainText('Primljeno+100,00 €Potrošeno−50,00 €')

  await button(page, 'Dodaj trošak').click()
  await amount(page).fill('0,56')
  await dialog(page).getByRole('radio', { name: 'Hrana' }).check()
  await save(page)
  await expect(account).toContainText('1.234,00 €')
  await page.getByRole('link', { name: 'Prethodni mjesec' }).click()
  await expect(region(page, 'Pregled mjeseca')).toContainText('Prosinac 2026.')
  await expect(account).toContainText('1.234,00 €')

  // Sutrašnji prihod ulazi u stanje kad taj dan dođe, i bez ponovnog otvaranja.
  await page.clock.setSystemTime(new Date('2027-01-15T00:01:00+01:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(account).toContainText('1.334,00 €')

  await account.click()
  await dialog(page).getByRole('button', { name: 'Iznos je u minusu' }).click()
  await page.keyboard.type('20')
  await save(page)
  await expect(account).toContainText('−20,00 €')
  await undo(page).click()
  await expect(account).toContainText('1.334,00 €')
  await account.click()
  await dialog(page).getByRole('button', { name: 'Ukloni' }).click()
  await expect(button(page, 'Upiši stanje računa')).toBeVisible()
  await undo(page).click()
  await expect(account).toContainText('1.334,00 €')
  expect(await read(page, 'moneyEntries')).toHaveLength(3)
})
