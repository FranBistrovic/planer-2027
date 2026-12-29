import { expect, type Page, type TestInfo } from '@playwright/test'
import { layoutProblems, type Data } from './helpers'
import { PNG } from 'pngjs'
import { nonPurplePixels, orchardBoxes, photoBoxes, textContrasts } from './pixels'

export const SCREENS = [
  ['Početna', '#/dan/2027-01-14', 'Dobar dan'],
  ['Kalendar', '#/mjesec/2027-01', 'Siječanj 2027.'],
  ['Faks', '#/faks', 'Faks'],
  ['Self care', '#/self-care/2027-01-14', 'Self care'],
  ['Knjižnica', '#/knjiznica', 'Knjižnica'],
  ['Kino', '#/kino', 'Kino'],
  ['Želje', '#/zelje', 'Želje'],
  ['Novac', '#/novac', 'Novac'],
  ['Postavke', '#/postavke', 'Postavke'],
] as const
/** Ekrani koji u traci pripadaju Kalendaru. */
export const INSIDE_CALENDAR = [
  ['Tjedan', '#/tjedan/2027-01-11', '11. – 17. siječnja'],
  ['Godina', '#/godina/2027', '2027.'],
] as const

interface Options {
  /** Dijalog prekriva ostatak ekrana, pa se ispod njega ne mjeri kontrast. */
  dialog?: boolean
  fullPage?: boolean
  /** Mjeri se samo kontrast ovih tekstova. */
  only?: string[]
}

/**
 * Snimka i sve provjere izgleda jednog ekrana, u objema temama i bez ponovnog
 * otvaranja: kontrast, ljubičasta paleta, dodirne površine, prelijevanje i zamućenja.
 */
export async function look(page: Page, info: TestInfo, name: string, { dialog, fullPage, only }: Options = {}) {
  await page.evaluate(() => document.fonts.ready)
  for (const colorScheme of ['light', 'dark'] as const) {
    const where = `${name}, ${colorScheme}`
    await page.emulateMedia({ colorScheme })
    // Prijelaz boja između tema mora završiti prije mjerenja.
    await page.evaluate(() => document.getAnimations().forEach((a) => { if (a instanceof CSSTransition) a.finish() }))
    if (!dialog) {
      const texts = await textContrasts(page, only)
      expect(texts.length, where).toBeGreaterThanOrEqual(only?.length ?? 8)
      expect(texts.filter((t) => !(t.worst >= 4.5)), where).toEqual([])
    }
    const path = `test-results/snimke/${info.project.name}-${colorScheme}-${name}.png`
    const shot = await page.screenshot({ path, scale: 'css', fullPage })
    expect(nonPurplePixels(shot, await orchardBoxes(page, fullPage), await photoBoxes(page, fullPage)), where).toEqual([])
    expect(await layoutProblems(page), where).toEqual({ small: [], overflow: 0 })
    const blurred = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => {
      const s = getComputedStyle(e)
      return (s.backdropFilter || s.getPropertyValue('-webkit-backdrop-filter') || 'none') !== 'none'
    }).length)
    expect(blurred, where).toBeGreaterThan(0)
    expect(blurred, where).toBeLessThanOrEqual(4)
  }
}

const TODAY = '2027-01-14'

/** Vlastita slika: namjerno zelena, jer samo slike smiju biti izvan palete. */
function photo(width: number, height: number, white = false): string {
  const png = new PNG({ width, height })
  for (let i = 0; i < png.data.length; i += 4) png.data.set(white ? [255, 255, 255, 255] : [40, 90 + (i / png.data.length) * 90, 60, 255], i)
  return PNG.sync.write(png).toString('base64')
}

/** Upisano stanje računa; uz unose iz `FULL` današnji je iznos 1.234,56 €. */
export const ACCOUNT: Data = {
  settings: [{ id: 'settings', theme: 'sustav', reduceTransparency: false, firstUsedAt: 1 }],
  moneyPlaces: [{ id: 'account', baseCents: 109_447 }],
}

/** Pun semestar: 20 predavanja tjedno (danas 5), 12 obaveza, 5 ispita i nekoliko dovršenih. */
export const STUDY: Data = {
  events: [
    ...[4, 4, 4, 5, 3].flatMap((count, day) => ['08:15', '10:15', '12:15', '14:15', '16:15'].slice(0, count).map((startTime, i) => ({
      category: 'Faks', title: ['Statistika', 'Metodologija istraživanja', 'Razvojna psihologija, seminar', 'Engleski jezik', 'Vježbe'][i],
      date: `2027-01-0${day + 4}`, startTime, endTime: `${String(Number(startTime.slice(0, 2)) + 1).padStart(2, '0')}:45`, recurrence: { freq: 'weekly' }, note: `Dvorana ${i + 1}`, studyKind: i === 4 ? 'exercise' : 'lecture',
    }))),
    ...['2027-01-15', '2027-01-22', '2027-02-02', '2027-02-09', '2027-02-16'].map((date, i) => (
      { category: 'Faks', title: `Ispit iz dužeg kolegija ${i + 1}`, date, startTime: '17:00', endTime: '18:30', note: 'Dvorana 2', studyKind: 'exam' })),
  ],
  tasks: [
    ...['2027-01-08', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-15', '2027-01-18', '2027-01-20', '2027-01-21', '2027-01-25', '2027-01-29', undefined, undefined]
      .map((date, i) => ({ category: 'Faks', title: `Predati zadatak za vježbe ${i + 1}`, ...(date && { date }), ...(i % 3 === 0 && { note: 'Statistika, poglavlje 6' }) })),
    ...[1, 2, 3].map((n) => ({ category: 'Faks', title: `Riješena vježba ${n}`, date: `2027-01-0${n}`, doneDate: `2027-01-0${n}` })),
  ],
}

/** Novac na svim mjestima, uz premještanje. Ukupno 1.311,56 €. */
export const PLACES: Data = {
  moneyPlaces: [{ id: 'account', baseCents: 114_447 }, { id: 'wallet', baseCents: 700 }, { id: 'other', baseCents: 2000 }],
  moneyTransfers: [{ from: 'account', to: 'wallet', amountCents: 5000, date: '2027-01-10', note: 'Bankomat' }],
}

/** Pun planer: nešto na svakom ekranu, i dan s više stavki nego što stane u Mjesec. */
export const FULL: Data = {
  events: [
    { category: 'Faks', title: 'Statistika, predavanje', date: '2027-01-07', startTime: '09:00', endTime: '10:30', recurrence: { freq: 'weekly' }, note: 'Dvorana 5', studyKind: 'lecture' },
    { category: 'Faks', title: 'Zimski ispitni rok', date: '2027-02-01', endDate: '2027-02-12' },
    { category: 'Trening', title: 'Pilates', date: '2027-01-05', startTime: '18:30', endTime: '19:30', recurrence: { freq: 'weekly' } },
    { category: 'Trening', title: 'Trčanje', date: '2027-01-14', startTime: '18:30' },
    { category: 'Zabava', title: 'Vikend na snijegu', date: '2027-01-22', endDate: '2027-01-24' },
    { category: 'Bookclub', title: 'Sastanak kluba', date: '2027-01-31', startTime: '19:00', recurrence: { freq: 'monthly' } },
    { category: 'Rođendan', title: 'Rođendan', date: '2027-01-20', recurrence: { freq: 'yearly' } },
    { category: 'Liječnik', title: 'Zubar', date: '2027-01-20', startTime: '11:15' },
    { category: 'Posao', title: 'Smjena u knjižari', date: '2027-01-09', recurrence: { freq: 'weekly' } },
    // Gust tjedan: preklapanja, kratki i cjelodnevni događaji, i četiri u isto vrijeme.
    { category: 'Posao', title: 'Sastanak tima', date: '2027-01-12', startTime: '10:00', endTime: '11:30' },
    { category: 'Zabava', title: 'Kava s ekipom', date: '2027-01-12', startTime: '10:45', endTime: '12:15' },
    { category: 'Liječnik', title: 'Podići nalaze', date: '2027-01-13', startTime: '08:30', endTime: '08:45' },
    { category: 'Posao', title: 'Inventura u knjižari', date: '2027-01-13', startTime: '13:00', endTime: '16:00' },
    { category: 'Zabava', title: 'Ručak s prijateljima', date: '2027-01-13', startTime: '13:00', endTime: '14:00' },
    { category: 'Bookclub', title: 'Preuzeti knjige', date: '2027-01-13', startTime: '13:30' },
    { category: 'Posao', title: 'Zamjena', date: '2027-01-13', startTime: '13:45', endTime: '14:30' },
    { category: 'Zabava', title: 'Izlet u prirodu', date: '2027-01-16', endDate: '2027-01-17' },
    { category: 'Faks', title: 'Kratki test', date: '2027-01-15', startTime: '09:30', endTime: '10:00', studyKind: 'exam' },
    { category: 'Faks', title: 'Praktikum', date: '2027-01-11', startTime: '12:00', endTime: '14:00', studyKind: 'exercise' },
    { category: 'Faks', title: 'Dan otvorenih vrata', date: '2027-01-15' },
  ],
  tasks: [
    { category: 'Faks', title: 'Ispisati skripte za kolokvij', date: '2027-01-12' },
    { category: 'Faks', title: 'Predati seminar iz statistike', date: '2027-01-14', time: '12:00' },
    { category: 'Faks', title: 'Prijaviti ispitni rok', date: '2027-01-14', doneDate: '2027-01-14' },
    { category: 'Faks', title: 'Pronaći članke za završni rad' },
    { category: 'Posao', title: 'Zaostala obaveza s dugim naslovom koji ide u dva reda', date: '2027-01-12' },
    { category: 'Posao', title: 'Poslati raspored smjena', date: '2027-01-14' },
    { category: 'Bookclub', title: 'Pročitati do 120. stranice', date: '2027-01-14' },
    { category: 'Zabava', title: 'Rezervirati stol za petak', date: '2027-01-14', time: '17:00' },
    ...['Vratiti knjige', 'Kupiti kartu za vlak', 'Poslati životopis'].map((title) => ({ category: 'Posao', title, date: '2027-01-15' })),
    ...[1, 2, 3, 4, 5].map((n) => ({ category: 'Faks', title: `Riješena vježba ${n}`, date: `2027-01-0${n}`, doneDate: `2027-01-0${n}` })),
  ],
  sleep: [{ date: TODAY, bedTime: '23:30', wakeTime: '07:00' }, { date: '2027-01-12', bedTime: '00:15', wakeTime: '08:35' }],
  drinks: [...[500, 500, 300].map((ml) => ({ date: TODAY, ml })), { date: '2027-01-11', ml: 2100 }],
  workouts: [TODAY, '2027-01-12'].map((date) => ({ date, type: 'Pilates', durationMin: 45, intensity: 2 })),
  dayNotes: [{ date: TODAY, text: 'Kratka bilješka o danu, dovoljno duga da prijeđe u drugi red.' }],
  steps: [{ date: TODAY, count: 6400 }],
  moods: [
    { date: TODAY, score: 4, text: 'Lijepa šetnja nakon predavanja.' },
    ...[5, 3, 2, 1, 4, 4, 5].map((score, i) => ({ date: `2027-01-0${i + 1}`, score })),
    ...[3, 4, 4, 5, 2].map((score, i) => ({ date: `2026-12-1${i}`, score })),
  ],
  medications: [
    { id: 'a', name: 'Lijek A', note: 'uz doručak' },
    { id: 'b', name: 'Lijek s nešto duljim nazivom' },
    { id: 'c', name: 'Lijek C' },
  ],
  medicationPlans: [
    { medicationId: 'a', kind: 'scheduled', amount: '1 tableta', slots: [{ part: 'morning', time: '08:00' }, { part: 'evening' }] },
    { medicationId: 'b', kind: 'scheduled', slots: [{ part: 'morning' }, { part: 'afternoon' }] },
    { medicationId: 'c', kind: 'asNeeded', amount: '10 ml', slots: [] },
  ].map((plan) => ({ from: '2027-01-10', start: '2027-01-10', state: 'active', ...plan })),
  medicationIntakes: [
    { medicationId: 'a', date: TODAY, part: 'morning', time: '08:10', amount: '1 tableta' },
    { medicationId: 'c', date: TODAY, time: '09:30', amount: '10 ml' },
  ],
  books: [
    { id: 'k1', title: 'Zločin i kazna', author: 'Fjodor M. Dostojevski', status: 'reading', totalPages: 624, coverShade: 1, quotes: ['Prvi citat.'] },
    { id: 'k2', title: 'Na Drini ćuprija', author: 'Ivo Andrić', status: 'reading', totalPages: 384, coverShade: 4, quotes: [] },
    { id: 'k3', title: 'Priče iz davnine', author: 'Ivana Brlić-Mažuranić', status: 'reading', coverShade: 3, quotes: [] },
    {
      id: 'k4', title: 'Starac i more', author: 'Ernest Hemingway', status: 'read', totalPages: 112, coverShade: 2, finishedDate: '2027-01-09', rating: 5,
      impression: 'Kratka, a dugo ostane. Dovoljno dug dojam da prijeđe u drugi red.', quotes: ['Prvi citat.', 'Drugi, nešto dulji citat koji sigurno ide u više od jednog reda.'],
    },
    { id: 'k5', title: 'Mali princ', author: 'Antoine de Saint-Exupéry', status: 'read', coverShade: 5, finishedDate: '2027-01-03', rating: 4, quotes: [] },
    { id: 'k6', title: 'Čudnovate zgode šegrta Hlapića', author: 'Ivana Brlić-Mažuranić', status: 'read', coverShade: 6, finishedDate: '2027-01-02', quotes: [] },
    ...['Proces', 'Ponos i predrasude', 'Šuma Striborova', 'Povratak Filipa Latinovicza', 'Tajni vrt', 'Dundo Maroje', 'Prosjaci i sinovi'].map((title, i) => (
      { id: `k2026${i}`, title, status: 'read', coverShade: (i % 6) + 1, finishedDate: `2026-0${i + 1}-11`, rating: (i % 5) + 1, quotes: [] })),
    { id: 'k7', title: 'Đuka Begović', author: 'Ivan Kozarac', status: 'read', coverShade: 5, rating: 4, quotes: [] },
  ],
  bookPages: [
    ...[42, 35, 58, 31].map((pages, i) => ({ bookId: 'k1', date: `2027-01-1${i}`, pages })),
    { id: 'p2', bookId: 'k2', date: TODAY, pages: 330 },
    { id: 'p3', bookId: 'k3', date: TODAY, pages: 62 },
    { id: 'p4', bookId: 'k4', date: '2027-01-08', pages: 60 },
    { id: 'p5', bookId: 'k4', date: '2027-01-09', pages: 52 },
  ],
  covers: [{ bookId: 'k4', data: photo(60, 90), mime: 'image/png' }],
  wishes: [
    { id: 'z1', kind: 'travel', title: 'Vikend u Beču', shade: 1, priceCents: 32_000, note: 'Muzeji i stare kavane.', fulfilledDate: '2027-01-09', paid: { cents: 34_550, arrival: '2027-01-08', departure: '2027-01-11' } },
    { id: 'z2', kind: 'travel', title: 'Skijanje s ekipom', shade: 4, priceCents: 68_000, paid: { cents: 123_456, arrival: '2027-01-22', departure: '2027-02-02' } },
    { id: 'z3', kind: 'travel', title: 'Pješice kroz Škotsku, od Glasgowa do Fort Williama i natrag', shade: 5, priceCents: 90_000, paid: { cents: 123_456, arrival: '2027-12-30', departure: '2028-01-02' } },
    {
      id: 'z4', kind: 'travel', title: 'Fjordovi u Norveškoj', shade: 3, priceCents: 125_000, url: 'https://www.example.com/fjordovi',
      note: 'Najbolje krajem svibnja, kad su slapovi najjači.\nVlak pa brod.',
    },
    { id: 'z10', kind: 'travel', title: 'Dva tjedna na otoku', shade: 2 },
    { id: 'z5', kind: 'thing', title: 'Stolna lampa', shade: 2, priceCents: 8990, fulfilledDate: '2026-12-24' },
    { id: 'z6', kind: 'thing', title: 'Slušalice', shade: 6, priceCents: 19_999 },
    { id: 'z7', kind: 'thing', title: 'Tečaj keramike četvrtkom navečer', shade: 3, priceCents: 14_000 },
    { id: 'z8', kind: 'thing', title: 'Gradski bicikl', shade: 4, priceCents: 54_900 },
    { id: 'z9', kind: 'thing', title: 'Akustična gitara', shade: 1 },
  ],
  wishImages: [
    // Sasvim bijela slika: naslov mora ostati čitljiv i na njoj.
    { wishId: 'z2', data: photo(90, 60, true), mime: 'image/png' },
    { wishId: 'z4', data: photo(900, 600), mime: 'image/png' },
    { wishId: 'z5', data: photo(60, 60), mime: 'image/png' },
    { wishId: 'z8', data: photo(600, 800), mime: 'image/png' },
  ],
  deals: [
    { id: 'o1', kind: 'mine', title: 'Ispeći pitu od jabuka', person: 'Lana', dueDate: TODAY },
    { id: 'o2', kind: 'theirs', title: 'Večera kad položim ispit', person: 'Marin', dueDate: '2027-01-12', note: 'Ja biram mjesto, a može i netko drugi ako smisli nešto bolje.' },
    { id: 'o3', kind: 'both', title: 'Jednom tjedno duga šetnja bez mobitela, i kad pada kiša i kad je najhladnije', person: 'Đurđica Probna', dueDate: '2027-03-01' },
    { id: 'o4', kind: 'both', title: 'Pogledati cijelu trilogiju' },
    { id: 'o5', kind: 'mine', title: 'Poslati razglednicu', person: 'Dora', doneDate: '2027-01-03' },
  ],
  debts: [
    { id: 'd1', direction: 'owe', person: 'Petra', amountCents: 4000, date: '2027-01-05', dueDate: TODAY, note: 'Karte za koncert', place: 'account' },
    { id: 'd2', direction: 'lent', person: 'Marin', amountCents: 2550, date: '2026-12-20', dueDate: '2027-01-10' },
    { id: 'd3', direction: 'lent', person: 'Iva', amountCents: 1000, date: '2027-01-02' },
  ],
  repayments: [
    { id: 'r1', debtId: 'd1', amountCents: 4000 - 1500, date: '2027-01-09', place: 'account' },
    { id: 'r3', debtId: 'd3', amountCents: 1000, date: '2027-01-08' },
  ],
  watched: [
    { id: 'g1', kind: 'film', title: 'Svjetionik broj sedam', shade: 1, watchedDate: '2027-01-13', place: 'cinema', companions: ['Tena', 'Vito'], rating: 5, impression: 'Tiha priča o dvoje čuvara i jednoj zimi. Zadnji kadar pamtim i danas, a glazba me pratila do kuće.' },
    {
      id: 'g2', kind: 'series', title: 'Kvart iza pruge', shade: 3, place: 'home', alone: true,
      seasons: [{ id: 's1', number: 1, watchedDate: '2026-11-02', rating: 5 }, { id: 's2', number: 2, watchedDate: '2027-01-11', rating: 4 }, { id: 's3', number: 3 }],
    },
    // Bijeli plakat s najduljim naslovom: tekst mora ostati čitljiv i na njemu.
    { id: 'g3', kind: 'film', title: 'Bijela tišina iznad beskrajno dugog zaleđenog jezera na sjeveru svijeta', shade: 2, watchedDate: '2027-01-09', place: 'cinema', rating: 4 },
    { id: 'g4', kind: 'film', title: 'Neobično dugo putovanje gospođe Klementine na kraj svijeta i natrag', shade: 5, watchedDate: '2027-01-06', place: 'home', companions: ['Mirta'], rating: 3 },
    { id: 'g5', kind: 'series', title: 'Noćna smjena u zoološkom', shade: 6, seasons: [{ id: 's4', watchedDate: '2027-01-02' }] },
    ...['Ponoćni tramvaj', 'Šuma koja pamti', 'Kradljivac kišobrana', 'Tri koraka do Mjeseca', 'Zadnja kokica', 'Ljeto tete Zore', 'Pansion Galeb', 'Mačak'].map((title, i) => (
      { id: `g2026${i}`, kind: 'film', title, shade: (i % 6) + 1, watchedDate: `2026-0${i + 1}-11`, place: i % 2 ? 'home' : 'cinema', rating: (i % 5) + 1 })),
    { id: 'g6', kind: 'film', title: 'Otok bez signala', shade: 4 },
  ],
  posters: [
    { watchedId: 'g1', data: photo(60, 90), mime: 'image/png' },
    { watchedId: 'g3', data: photo(60, 90, true), mime: 'image/png' },
  ],
  moneyEntries: ([
    ['2026-12-01', 'Plaća', 42_000], ['2026-12-03', 'Stan i računi', -26_000, 'Najam'], ['2026-12-10', 'Hrana', -9640], ['2026-12-15', 'Stipendija', 20_000],
    ['2026-12-18', 'Odjeća', -11_990, 'Zimske čizme'], ['2026-12-21', 'Ostalo', -14_500], ['2026-12-31', 'Hrana', -7815],
    ['2027-01-01', 'Plaća', 46_000, 'Prosinac'], ['2027-01-03', 'Stan i računi', -26_000, 'Najam'], ['2027-01-04', 'Hrana', -4285, 'Tjedna kupnja'],
    ['2027-01-05', 'Stan i računi', -3890, 'Internet i mobitel'], ['2027-01-07', 'Prijevoz', -1725, 'Mjesečna karta'], ['2027-01-08', 'Faks', -2460, 'Skripta i kopiranje'],
    ['2027-01-09', 'Izlasci', -1850, 'Kino i dulja bilješka koja u uskom stupcu ide u drugi red'], ['2027-01-11', 'Stipendija', 20_000], ['2027-01-11', 'Hrana', -3812, 'Tjedna kupnja'],
    ['2027-01-12', 'Zdravlje', -1290], ['2027-01-13', 'Izlasci', -1240, 'Ručak s ekipom'], ['2027-01-13', 'Odjeća', -2999], [TODAY, 'Poklon', 5000],
    [TODAY, 'Hrana', -675], [TODAY, 'Izlasci', -320, 'Kava'],
  ] as [string, string, number, string?][]).map(([date, category, cents, note]) => (
    { date, category, kind: cents > 0 ? 'income' : 'expense', amountCents: Math.abs(cents), ...(note && { note }) })),
}
