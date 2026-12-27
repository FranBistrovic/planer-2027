import { expect, test, type Page } from '@playwright/test'
import { dayTitle, group, heading, layoutProblems, NOW, openDay, read, seed, TODAY } from './helpers'

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install({ time: NOW })
})
test.afterEach(() => expect(errors).toEqual([]))

const dialog = (page: Page) => page.getByRole('dialog')
const save = (page: Page) => dialog(page).getByRole('button', { name: 'Spremi', exact: true }).click()
const undo = (page: Page) => page.getByRole('status').getByRole('button', { name: 'Poništi' }).last().click()
const event = (page: Page, title: string) => page.getByRole('button', { name: `Uredi događaj: ${title}` })
const day = (page: Page, label: string) => page.getByRole('main').getByRole('link', { name: new RegExp(`^${label}`) })

test('novi događaj iz Mjeseca vidi se u svim prikazima, a dodir na dan otvara Početnu', async ({ page }) => {
  await page.goto('#/mjesec/2027-05')
  await expect(page.getByText('Ovaj mjesec još nema događaja ni obaveza.')).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj događaj' }).click()
  await expect(dialog(page).getByLabel('Datum', { exact: true })).toHaveValue('2027-05-01')
  await dialog(page).getByLabel('Naslov').fill('Put')
  await dialog(page).getByLabel('Kategorija').selectOption('Zabava')
  await dialog(page).getByLabel('Datum', { exact: true }).fill('2027-05-30')
  await dialog(page).getByLabel(/^Završetak/).fill('2027-05-29')
  await save(page)
  await expect(dialog(page).getByRole('alert')).toHaveText('Završetak ne može biti prije početka.')
  await dialog(page).getByLabel(/^Završetak/).fill('2027-06-01')
  await expect(dialog(page).getByRole('alert')).toHaveText('')
  await save(page)
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByText('Dodano: Put, 30. 5.')).toBeVisible()

  // Blagdan i događaj istog dana; višednevni i u sljedećem mjesecu.
  await expect(day(page, 'Nedjelja, 30. svibnja; Dan državnosti; Zabava: Put')).toBeVisible()
  await expect(day(page, 'Utorak, 1. lipnja; Zabava: Put')).toBeVisible()
  await page.getByRole('link', { name: 'Godina' }).click()
  await expect(heading(page)).toHaveText('2027.')
  await day(page, 'Utorak, 1. lipnja; Zabava: Put').click()
  await expect(dayTitle(page)).toHaveText('Utorak, 1. lipnja')
  await expect(event(page, 'Put')).toContainText('30. 5. – 1. 6.')
  await page.goBack()
  await page.getByRole('link', { name: 'Otvori lipanj' }).click()
  await day(page, 'Srijeda, 2. lipnja').click()
  await expect(dayTitle(page)).toHaveText('Srijeda, 2. lipnja')
  await expect(event(page, 'Put')).toHaveCount(0)
})

test('prekidač čuva razdoblje koje se gleda', async ({ page }) => {
  const view = (name: string) => page.getByRole('group', { name: 'Prikaz kalendara' }).getByRole('link', { name })
  await page.goto('#/mjesec/2027-05')
  await view('Godina').click()
  await expect(view('Godina')).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('#m-2027-05')).toBeInViewport()
  await view('Mjesec').click()
  await expect(heading(page)).toHaveText('Svibanj 2027.')
  await view('Tjedan').click()
  await expect(page).toHaveURL(/tjedan\/2027-04-26$/)
  await view('Mjesec').click()
  await expect(heading(page)).toHaveText('Svibanj 2027.')
  await page.getByRole('button', { name: 'Danas' }).click()
  await expect(heading(page)).toHaveText('Siječanj 2027.')
  await view('Tjedan').click()
  await expect(page).toHaveURL(/tjedan\/2027-01-11$/)
})

test('ponavljanje: samo taj, cijeli niz i poništavanje', async ({ page }) => {
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await page.getByRole('button', { name: 'Dodaj događaj' }).click()
  await dialog(page).getByLabel('Naslov').fill('Predavanje')
  await dialog(page).getByRole('radio', { name: 'S vremenom' }).check()
  await dialog(page).getByLabel('Od', { exact: true }).fill('09:00')
  await dialog(page).getByLabel(/^Do \(/).fill('08:00')
  await dialog(page).getByLabel('Ponavljanje').selectOption('Tjedno')
  await save(page)
  await expect(dialog(page).getByRole('alert')).toContainText('Kraj mora biti nakon početka.')
  await dialog(page).getByRole('button', { name: 'Ukloni vrijeme završetka' }).click()
  await expect(dialog(page).getByRole('alert')).toHaveText('')
  expect((await layoutProblems(page))).toEqual({ small: [], overflow: 0 })
  await save(page)
  await expect(group(page, 'Faks').getByRole('listitem')).toHaveText('09:00Predavanjeponavlja se tjedno')

  await openDay(page, '#/dan/2027-01-21', 'Četvrtak, 21. siječnja')
  const remove = async (choice: string | RegExp) => {
    await event(page, 'Predavanje').click()
    await expect(dialog(page)).toContainText('Izmjene vrijede za cijeli niz.')
    await dialog(page).getByRole('button', { name: 'Obriši' }).click()
    await expect(dialog(page).getByRole('heading')).toHaveText('Obrisati događaj?')
    await expect(dialog(page).getByRole('heading')).toBeFocused()
    await dialog(page).getByRole('button', { name: choice }).click()
  }
  await remove('Odustani')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await expect(event(page, 'Predavanje')).toBeVisible()
  await remove('Samo četvrtak, 21. siječnja')
  await expect(event(page, 'Predavanje')).toHaveCount(0)
  await undo(page)
  await expect(event(page, 'Predavanje')).toBeVisible()
  await remove('Samo četvrtak, 21. siječnja')
  await expect(event(page, 'Predavanje')).toHaveCount(0)

  await openDay(page, '#/dan/2027-01-28', 'Četvrtak, 28. siječnja')
  // Druga izmjena čuva obrisani dan, a promjena učestalosti upozorava.
  await event(page, 'Predavanje').click()
  await dialog(page).getByLabel('Bilješka').fill('dvorana 5')
  await save(page)
  await expect(event(page, 'Predavanje')).toContainText('dvorana 5')
  expect(await read(page, 'events')).toMatchObject([{ excludedDates: ['2027-01-21'] }])
  await event(page, 'Predavanje').click()
  await dialog(page).getByLabel('Ponavljanje').selectOption('Dnevno')
  await save(page)
  await expect(dialog(page)).toContainText('Pojedinačno obrisani dani (21. 1.)')
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await expect(dialog(page).getByLabel('Ponavljanje')).toHaveValue('daily')
  expect(await read(page, 'events')).toMatchObject([{ excludedDates: ['2027-01-21'], recurrence: { freq: 'weekly' } }])
  await save(page)
  await dialog(page).getByRole('button', { name: 'Spremi promjenu' }).click()
  await expect(dialog(page)).toBeHidden()
  await openDay(page, '#/dan/2027-01-21', 'Četvrtak, 21. siječnja')
  await expect(event(page, 'Predavanje')).toBeVisible()

  await remove('Cijeli niz')
  await expect(page.getByText('Cijeli niz je obrisan')).toBeVisible()
  expect(await read(page, 'events')).toEqual([])
  await page.getByRole('link', { name: 'Kalendar' }).click()
  await undo(page)
  await expect(day(page, 'Petak, 22. siječnja; Faks: Predavanje, 09:00')).toBeVisible()
})

test('"Odrađeno" stvara jedan trening, a brisanjem je plan opet neodrađen', async ({ page }) => {
  await seed(page, { events: [
    { category: 'Trening', title: 'Trčanje uz rijeku', date: '2027-01-12', startTime: '18:30', endTime: '19:20', recurrence: { freq: 'daily' } },
    { category: 'Faks', title: 'Vježbe', date: '2027-01-14' },
  ] })
  const done = page.getByRole('button', { name: 'Odrađeno: Trčanje uz rijeku' })
  await expect(page.getByRole('button', { name: /^Odrađeno/ })).toHaveCount(1)
  await done.click()
  await expect(dialog(page).getByRole('radio', { name: 'Trčanje' })).toBeChecked()
  await expect(dialog(page).getByLabel('Drugo trajanje u minutama')).toHaveValue('50')
  await dialog(page).getByRole('button', { name: 'Spremi' }).dblclick()
  await expect(done).toHaveCount(0)
  await expect(group(page, 'Trening')).toContainText('Odrađeno')
  expect(await read(page, 'workouts')).toMatchObject([{ type: 'Trčanje', durationMin: 50, date: '2027-01-14', eventId: 'events0', occurrenceDate: '2027-01-14' }])

  await page.getByRole('button', { name: /^Trčanje 50 min/ }).click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await dialog(page).getByRole('button', { name: 'Potvrdi brisanje' }).click()
  await expect(done).toBeVisible()

  await openDay(page, '#/dan/2027-01-13', 'Srijeda, 13. siječnja')
  await expect(done).toBeVisible()
  // Budući trening još se ne može odraditi.
  await openDay(page, '#/dan/2027-01-15', 'Petak, 15. siječnja')
  await expect(event(page, 'Trčanje uz rijeku')).toBeVisible()
  await expect(done).toHaveCount(0)
})

test('Faks: četiri skupine nad istim zapisima, kvačica se vidi i na Početnoj', async ({ page }) => {
  await page.goto('#/faks')
  await expect(page.getByRole('heading', { name: 'Sve za faks na jednom mjestu' })).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj obavezu' }).click()
  await expect(dialog(page).getByRole('heading')).toHaveText('Nova obaveza')
  await expect(dialog(page).getByRole('button', { name: 'Obriši' })).toHaveCount(0)
  await dialog(page).getByLabel('Naslov').fill('Prva')
  await save(page)
  await expect(group(page, 'Ovaj tjedan').getByRole('listitem')).toHaveText('DanasPrva')

  await seed(page, {
    events: [
      { category: 'Faks', title: 'Predavanje', date: '2027-01-07', startTime: '09:00', endTime: '10:30', recurrence: { freq: 'weekly' } },
      { category: 'Posao', title: 'Smjena', date: '2027-01-14' },
    ],
    tasks: [
      { category: 'Faks', title: 'Stara', date: '2027-01-13' },
      { category: 'Faks', title: 'Bez datuma' },
      { category: 'Faks', title: 'Kasnija', date: '2027-01-18' },
      { category: 'Posao', title: 'Tuđa', date: '2027-01-14' },
    ],
  })
  await page.getByRole('link', { name: 'Faks', exact: true }).click()
  const items = (name: string) => group(page, name).getByRole('listitem')
  await expect(items('Zaostalo')).toHaveText(['Sri, 13. 1.Stara'])
  await expect(items('Ovaj tjedan')).toHaveText(['Danas09:00–10:30Predavanjeponavlja se tjedno', 'DanasPrva'])
  await expect(items('Kasnije')).toHaveText(['Pon, 18. 1.Kasnija', /^Čet, 21\. 1\..*Predavanje/, 'Bez datumaBez datuma'])
  await expect(items('Gotovo')).toHaveText([/^Čet, 7\. 1\..*Predavanje/])

  await page.getByRole('checkbox', { name: 'Gotovo: Stara' }).click()
  await expect(items('Gotovo')).toHaveText([/Stara$/, /Predavanje/])
  await expect(group(page, 'Zaostalo')).toHaveCount(0)
  await page.getByRole('link', { name: 'Početna' }).click()
  await expect(page.getByRole('checkbox', { name: 'Gotovo: Stara' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Gotovo: Prva' }).click()
  await page.getByRole('link', { name: 'Faks', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Gotovo: Prva' })).toBeChecked()
  expect(await read(page, 'tasks')).toHaveLength(5)

  await page.getByRole('button', { name: /^Uredi: Kasnija/ }).click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await expect(items('Kasnije')).toHaveCount(2)
  await undo(page)
  await expect(items('Kasnije')).toHaveCount(3)
  await page.getByRole('button', { name: /^Uredi događaj: Predavanje, Čet, 21/ }).click()
  await dialog(page).getByRole('button', { name: 'Obriši' }).click()
  await dialog(page).getByRole('button', { name: 'Samo četvrtak, 21. siječnja' }).click()
  await expect(items('Kasnije')).toHaveText([/Kasnija/, /^Čet, 28\. 1\..*Predavanje/, /Bez datuma/])
})
