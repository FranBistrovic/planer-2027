import { expect, test, type Page } from '@playwright/test'
import { group, NOW, openDay, read, seed, TODAY } from './helpers'

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install({ time: NOW })
})
test.afterEach(() => expect(errors).toEqual([]))

const dialog = (page: Page) => page.getByRole('dialog')
const title = (page: Page) => dialog(page).getByRole('heading')
const field = (page: Page, name: string | RegExp) => dialog(page).getByLabel(name, { exact: typeof name === 'string' })
const kind = (page: Page, name: string) => dialog(page).getByRole('radio', { name, exact: true })
const submit = (page: Page) => dialog(page).getByRole('button', { name: 'Spremi', exact: true }).click()
const undo = (page: Page) => page.getByRole('status').getByRole('button', { name: 'Poništi' }).last().click()
const items = (page: Page, name: string) => page.getByRole('region', { name, exact: true }).getByRole('listitem')
const edit = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Uredi( događaj)?: ${name}`) }).first()

async function save(page: Page) {
  await submit(page)
  await expect(dialog(page)).toBeHidden()
}
async function openStudy(page: Page) {
  await page.goto('#/faks')
  await expect(page.getByRole('heading', { level: 1, name: 'Faks' })).toBeVisible()
}
async function add(page: Page, name: string) {
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await kind(page, name).check()
}

test('unos sve četiri vrste i njihovo mjesto', async ({ page }) => {
  await openStudy(page)
  await add(page, 'Predavanje')
  await expect(title(page)).toHaveText('Novo predavanje')
  await expect(field(page, 'Kategorija')).toHaveCount(0)
  await expect(kind(page, 'Tjedno')).toBeChecked()
  await field(page, 'Predmet').fill('Statistika')
  await field(page, 'Početak').fill('09:00')
  await field(page, 'Kraj').fill('10:30')
  await field(page, 'Dvorana ili bilješka').fill('Dvorana 5')
  await field(page, /^Do datuma/).fill('2027-06-10')
  await save(page)

  await add(page, 'Vježbe')
  await field(page, 'Predmet').fill('Praktikum')
  await field(page, 'Početak').fill('12:00')
  await field(page, 'Kraj').fill('13:00')
  await kind(page, 'Ne ponavlja se').check()
  await expect(field(page, /^Do datuma/)).toHaveCount(0)
  await save(page)

  await add(page, 'Ispit')
  await expect(dialog(page).getByText('Ponavljanje')).toHaveCount(0)
  await field(page, 'Naziv').fill('Kolokvij')
  await field(page, /^Vrijeme/).fill('15:00')
  await save(page)

  await add(page, 'Obaveza')
  await field(page, 'Naslov').fill('Seminar')
  await save(page)

  await expect(items(page, 'Raspored')).toHaveText([
    '09:00–10:30StatistikaPredavanje · Dvorana 5', '12:00–13:00PraktikumVježbe', '15:00KolokvijIspit',
  ])
  // Jednokratne vježbe nisu među ispitima.
  await expect(items(page, 'Ispiti i rokovi')).toHaveText(['14. 1.četKolokvijIspit · 15:00'])
  await expect(items(page, 'Obaveze')).toHaveText(['SeminarDanas'])
  const events = await read(page, 'events')
  expect(events).toHaveLength(3)
  expect(events.find((e) => e.title === 'Statistika')).toMatchObject({ studyKind: 'lecture', recurrence: { freq: 'weekly', until: '2027-06-10' } })
  expect(events.find((e) => e.title === 'Praktikum')).toMatchObject({ studyKind: 'exercise' })
  expect(events.find((e) => e.title === 'Kolokvij')).toMatchObject({ studyKind: 'exam', startTime: '15:00' })
  expect(events.filter((e) => e.recurrence)).toHaveLength(1)

  // Vrsta se nazivom vidi i na Početnoj, u Mjesecu i u Tjednu.
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  await expect(edit(page, 'Statistika')).toContainText('Predavanje, do 10:30')
  await page.goto('#/mjesec/2027-01')
  await expect(page.getByRole('link', { name: /Faks: Kolokvij, 15:00, Ispit/ })).toBeVisible()
  await expect(page.getByText('Vježbe', { exact: true })).toBeVisible()
  await page.goto('#/tjedan/2027-01-11')
  await expect(page.getByRole('button', { name: /^Faks: Statistika, 09:00–10:30, Predavanje/ })).toBeVisible()
})

test('promjena vrste tijekom unosa čuva upisano', async ({ page }) => {
  await openStudy(page)
  await add(page, 'Obaveza')
  await field(page, 'Naslov').fill('Mikrobiologija')
  await field(page, /^Datum/).fill('2027-01-20')
  await field(page, /^Vrijeme/).fill('11:15')
  await field(page, 'Bilješka').fill('Dvorana 2')
  await kind(page, 'Predavanje').check()
  await expect(field(page, 'Predmet')).toHaveValue('Mikrobiologija')
  await expect(field(page, 'Dan')).toHaveValue('2027-01-20')
  await expect(field(page, 'Početak')).toHaveValue('11:15')
  await expect(field(page, 'Dvorana ili bilješka')).toHaveValue('Dvorana 2')
  await kind(page, 'Ispit').check()
  await expect(field(page, 'Naziv')).toHaveValue('Mikrobiologija')
  await expect(field(page, /^Vrijeme/)).toHaveValue('11:15')
  await save(page)
  expect(await read(page, 'tasks')).toEqual([])
  expect(await read(page, 'events')).toMatchObject([{ title: 'Mikrobiologija', date: '2027-01-20', startTime: '11:15', note: 'Dvorana 2', studyKind: 'exam' }])
})

test('obaveza u ispit i natrag, uz datum i "Poništi"', async ({ page }) => {
  await seed(page, { tasks: [{ category: 'Faks', title: 'Kolokvij', note: 'Poglavlja 1-3' }] })
  await openStudy(page)
  await edit(page, 'Kolokvij').click()
  await kind(page, 'Ispit').check()
  await expect(dialog(page)).toContainText('Obaveza nema datum.')
  await submit(page)
  // Bez datuma se ništa ne sprema.
  await expect(dialog(page)).toBeVisible()
  expect(await read(page, 'events')).toEqual([])
  await field(page, 'Datum').fill('2027-01-20')
  await dialog(page).getByRole('button', { name: 'Spremi', exact: true }).dblclick()
  await expect(page.getByText('Pretvoreno u ispit')).toBeVisible()
  await expect(items(page, 'Obaveze')).toHaveCount(0)
  await expect(items(page, 'Ispiti i rokovi')).toHaveCount(1)
  expect(await read(page, 'tasks')).toEqual([])
  await undo(page)
  await expect(items(page, 'Obaveze')).toHaveText(['KolokvijBez datuma · Poglavlja 1-3'])
  await expect(items(page, 'Ispiti i rokovi')).toHaveCount(0)
  expect(await read(page, 'events')).toEqual([])
})

test('niz u obavezu: upozorenje, dan na kojem je otvoren i "Poništi"', async ({ page }) => {
  await seed(page, { events: [
    { category: 'Faks', title: 'Statistika', date: '2027-01-07', startTime: '09:00', endTime: '10:30', recurrence: { freq: 'weekly' }, excludedDates: ['2027-01-21'], studyKind: 'lecture' },
  ] })
  const before = await read(page, 'events')
  await openStudy(page)
  await edit(page, 'Statistika').click()
  await expect(field(page, 'Početak niza')).toHaveValue('2027-01-07')
  await kind(page, 'Obaveza').check()
  await expect(field(page, /^Datum/)).toHaveValue('2027-01-14')
  await submit(page)
  await expect(dialog(page)).toContainText('Od cijelog niza ostaje samo jedna obaveza, četvrtak, 14. siječnja.')
  expect(await read(page, 'events')).toEqual(before)
  await dialog(page).getByRole('button', { name: 'Odustani' }).click()
  await submit(page)
  await dialog(page).getByRole('button', { name: 'Pretvori u obavezu' }).click()
  await expect(items(page, 'Obaveze')).toHaveText(['StatistikaDanas, 09:00'])
  await expect(items(page, 'Raspored')).toHaveCount(0)
  await undo(page)
  await expect(items(page, 'Raspored')).toHaveCount(1)
  await expect(items(page, 'Obaveze')).toHaveCount(0)
  expect(await read(page, 'events')).toEqual(before.map((e) => ({ ...e, updatedAt: expect.any(Number) })))
  expect(await read(page, 'tasks')).toEqual([])
})

test('stari događaj bez vrste ostaje kakav je dok se vrsta ne odabere', async ({ page }) => {
  await seed(page, { events: [{ category: 'Faks', title: 'Zimski rok', date: '2027-01-14', endDate: '2027-01-20' }] })
  await openStudy(page)
  await expect(items(page, 'Ispiti i rokovi')).toHaveCount(1)
  await edit(page, 'Zimski rok').click()
  await expect(title(page)).toHaveText('Događaj')
  await expect(dialog(page).getByRole('radio', { checked: true })).toHaveCount(1) // samo "Cijeli dan"
  await field(page, 'Bilješka').fill('referada')
  await save(page)
  expect((await read(page, 'events'))[0]).not.toHaveProperty('studyKind')

  // Već upisan završetak ostaje vidljiv i sačuvan.
  await edit(page, 'Zimski rok').click()
  await kind(page, 'Ispit').check()
  await expect(field(page, /^Završetak/)).toHaveValue('2027-01-20')
  await save(page)
  expect(await read(page, 'events')).toMatchObject([{ studyKind: 'exam', endDate: '2027-01-20', note: 'referada' }])
  await edit(page, 'Zimski rok').click()
  await kind(page, 'Predavanje').check()
  await field(page, 'Početak').fill('08:00')
  await field(page, 'Kraj').fill('09:00')
  await save(page)
  await expect(items(page, 'Ispiti i rokovi')).toHaveCount(0)
  await undo(page)
  await expect(items(page, 'Ispiti i rokovi')).toHaveCount(1)
})

test('izbor vrste na Početnoj i u Kalendaru, i kad je Faks preimenovan', async ({ page }) => {
  await seed(page, {})
  const [study] = (await read(page, 'categories')).filter((c) => c.isStudy)
  await seed(page, { categories: [{ ...study, name: 'Akademija' }] })
  await page.getByRole('button', { name: 'Dodaj obavezu' }).click()
  await expect(kind(page, 'Obaveza')).toBeChecked()
  await field(page, 'Kategorija').selectOption('Posao')
  await expect(kind(page, 'Obaveza')).toHaveCount(0)
  await field(page, 'Kategorija').selectOption('Akademija')
  await field(page, 'Naslov').fill('Anatomija')
  await kind(page, 'Vježbe').check()
  await field(page, 'Početak').fill('08:00')
  await field(page, 'Kraj').fill('09:30')
  await save(page)
  await expect(group(page, 'Akademija').getByRole('listitem')).toContainText('Vježbe, do 09:30')

  await page.goto('#/mjesec/2027-01')
  await page.getByRole('button', { name: 'Dodaj događaj' }).click()
  await field(page, 'Naslov').fill('Prijava ispita')
  await kind(page, 'Obaveza').check()
  await expect(field(page, /^Datum/)).toHaveValue('2027-01-14')
  await save(page)
  await expect(page.getByText('Dodano: Prijava ispita')).toBeVisible()
  expect(await read(page, 'tasks')).toMatchObject([{ title: 'Prijava ispita', categoryId: study.id, date: '2027-01-14' }])
  expect(await read(page, 'events')).toMatchObject([{ title: 'Anatomija', categoryId: study.id, studyKind: 'exercise', recurrence: { freq: 'weekly' } }])

  await page.goto('#/faks')
  await expect(items(page, 'Raspored')).toHaveCount(1)
  await expect(items(page, 'Obaveze')).toHaveCount(1)
})
