import { expect, type Page } from '@playwright/test'

export const NOW = new Date('2027-01-14T10:00:00+01:00')
export const TODAY = '#/dan/2027-01-14'

export const heading = (page: Page) => page.getByRole('heading', { level: 1 })
/** Datum prikazan na Početnoj: danas uz pozdrav, a drugim danima kao naslov. */
export const dayTitle = (page: Page) => page.locator('main header time')
export const group = (page: Page, category: string) => page.getByRole('region', { name: category, exact: true })

export async function openDay(page: Page, hash: string, title: string) {
  await page.goto(hash)
  await expect(dayTitle(page)).toHaveText(title)
}

export async function addTask(page: Page, category: string, title: string, time?: string) {
  await page.getByRole('button', { name: 'Dodaj obavezu' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nova obaveza' })
  await dialog.getByLabel('Naslov').fill(title)
  await dialog.getByLabel('Kategorija').selectOption(category)
  if (time) await dialog.getByLabel('Vrijeme (neobavezno)').fill(time)
  await dialog.getByRole('button', { name: 'Spremi' }).click()
  await expect(dialog).toBeHidden()
  await expect(group(page, category).getByRole('button', { name: `Uredi: ${title}` })).toBeVisible()
}

/** Dodirne površine manje od 44 px i vodoravno prelijevanje. Dvanaest stupaca godine ne može biti toliko široko, pa su zato visoki. */
export const layoutProblems = (page: Page) =>
  page.evaluate(() => ({
    small: [...document.querySelectorAll('a, button, input, select, textarea')]
      .filter((e) => !e.matches('.chart-hit'))
      .filter((e) => e.checkVisibility())
      .map((e) => [e.getAttribute('aria-label') ?? e.textContent, e.getBoundingClientRect()] as const)
      .filter(([, r]) => r.width < 43.9 || r.height < 43.9)
      .map(([t, r]) => `${t} ${r.width}x${r.height}`),
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  }))

type Row = Record<string, unknown>
/** Zapisi po tablicama. `category` je naziv početne kategorije (za novac one iste vrste), a ID i vremena dodaju se sami. Slika je base64. */
export type Data = Record<string, Row[]>

/** Upisuje zapise izravno u otvorenu bazu, pa osvježi stranicu. */
export async function put(page: Page, data: Data) {
  await page.evaluate((data) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('planer-2027')
    open.onsuccess = () => {
      const tx = open.result.transaction([...new Set(['categories', 'moneyCategories', ...Object.keys(data)])], 'readwrite')
      const all = tx.objectStore('categories').getAll()
      const money = tx.objectStore('moneyCategories').getAll()
      money.onsuccess = () => {
        for (const [table, rows] of Object.entries(data)) {
          const store = tx.objectStore(table)
          rows.forEach(({ category, ...row }, i) => store.put({
            ...(store.keyPath === 'id' && { id: `${table}${i}`, createdAt: i }),
            ...(category !== undefined && {
              categoryId: (table === 'moneyEntries' ? money.result.filter((c) => c.kind === row.kind) : all.result).find((c) => c.name === category).id,
            }),
            ...(table === 'events' && { excludedDates: [] }),
            updatedAt: 1,
            ...row,
            ...(['covers', 'wishImages', 'posters'].includes(table) && { data: Uint8Array.from(atob(row.data as string), (c) => c.charCodeAt(0)).buffer }),
          }))
        }
      }
      tx.oncomplete = () => { open.result.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }), data)
  await page.reload()
}

/** Otvara današnji dan nove baze i puni je zadanim zapisima. */
export async function seed(page: Page, data: Data) {
  await openDay(page, TODAY, 'Četvrtak, 14. siječnja')
  // Baza postoji tek kad se dan učita.
  await expect(page.getByRole('heading', { name: 'Obaveze' })).toBeVisible()
  await put(page, data)
  await expect(page.getByRole('heading', { name: 'Obaveze' })).toBeVisible()
}

/** Svi zapisi tablice. */
export const read = (page: Page, table: string) => page.evaluate((table) => new Promise<Record<string, unknown>[]>((resolve) => {
  const open = indexedDB.open('planer-2027')
  open.onsuccess = () => {
    const all = open.result.transaction(table).objectStore(table).getAll()
    all.onsuccess = () => { open.result.close(); resolve(all.result) }
  }
}), table)

/** Dani s 0 do 3 ispunjena cilja: tekućina, pa koraci, pa san. */
export function goalDays(days: Record<string, number>): Data {
  const reached = (goal: number) => Object.keys(days).filter((date) => days[date] >= goal)
  return {
    drinks: reached(1).map((date) => ({ id: date, date, ml: 2000 })),
    steps: reached(2).map((date) => ({ date, count: 10_000 })),
    sleep: reached(3).map((date) => ({ date, bedTime: '23:00', wakeTime: '07:00' })),
  }
}
