import { describe, expect, it } from 'vitest'
import type { Task } from '../src/data/types'
import { formatShort } from '../src/domain/dates'
import { greeting } from '../src/domain/greeting'
import type { Occurrence } from '../src/domain/recurrence'
import { isOverdue, isShownOn, movedMessage, orderEntries, type Entry } from '../src/domain/tasks'
import { assignColumns } from '../src/features/day/columns'

let order = 0
const task = (title: string, date?: string, doneDate?: string): Task =>
  ({ id: title, title, categoryId: 'k', date, doneDate, createdAt: ++order, updatedAt: 1 })
const titles = (tasks: Task[], date: string, today: string) => 
  orderEntries(tasks.filter((t) => isShownOn(t, date, today)), [], date).map((e) => e.id)

/** Događaj u popisu nosi i datum pojavljivanja; ovdje je dovoljan naziv. */
const ids = (entries: Entry[]) => entries.map((e) => (e.kind === 'event' ? e.occurrence.event.id : e.id))

describe('obaveze na danu', () => {
  const tasks = [
    task('današnja', '2027-01-14'),
    task('bez datuma'),
    task('zaostala', '2027-01-12'),
    task('zaostala iz prošle godine', '2026-12-31'),
    task('sutrašnja', '2027-01-15'),
    task('današnja gotova', '2027-01-14', '2027-01-13'),
    task('zaostala dovršena danas', '2027-01-10', '2027-01-14'),
    task('bez datuma dovršena danas', undefined, '2027-01-14'),
    task('bez datuma dovršena jučer', undefined, '2027-01-13'),
    task('davno gotova', '2027-01-05', '2027-01-05'),
  ]

  it('danas: zaostale prve, zatim današnje, bez datuma, a gotove na dnu', () => {
    expect(titles(tasks, '2027-01-14', '2027-01-14')).toEqual([
      'zaostala iz prošle godine', 'zaostala', 'današnja', 'bez datuma',
      'zaostala dovršena danas', 'današnja gotova', 'bez datuma dovršena danas',
    ])
  })

  it('drugi dani: samo obaveze s tim datumom i dovršene tog dana', () => {
    expect(titles(tasks, '2027-01-13', '2027-01-14')).toEqual(['današnja gotova', 'bez datuma dovršena jučer'])
    expect(titles(tasks, '2027-01-12', '2027-01-14')).toEqual(['zaostala'])
    expect(titles(tasks, '2027-01-15', '2027-01-14')).toEqual(['sutrašnja'])
    expect(titles(tasks, '2027-01-16', '2027-01-14')).toEqual([])
  })

  describe('redoslijed u kategoriji', () => {
    const timed = (title: string, time: string, date = '2027-01-14', doneDate?: string): Task => ({ ...task(title, date, doneDate), time })
    const event = (id: string, startTime?: string): Occurrence => ({
      event: { id, title: id, date: '2027-01-14', startTime, categoryId: 'k', excludedDates: [], updatedAt: 1 },
      start: '2027-01-14',
      end: '2027-01-14',
    })
    const list = [
      task('bez vremena', '2027-01-14'),
      timed('u 14', '14:00'),
      timed('gotova u 8', '08:00', '2027-01-14', '2027-01-14'),
      timed('u 9:05', '09:05'),
      timed('zaostala u 18', '18:00', '2027-01-13'),
      timed('zaostala u 7', '07:00', '2027-01-13'),
      task('zaostala starija', '2027-01-12'),
      task('bez datuma'),
    ]
    const events = [event('događaj u 20', '20:30'), event('cijeli dan'), event('događaj u 9', '09:00')]

    it('zaostale, događaji i obaveze s vremenom zajedno, bez vremena, gotove', () => {
      expect(ids(orderEntries(list, events, '2027-01-14'))).toEqual([
        'zaostala starija', 'zaostala u 7', 'zaostala u 18',
        'događaj u 9', 'u 9:05', 'u 14', 'događaj u 20',
        'cijeli dan', 'bez vremena', 'bez datuma',
        'gotova u 8',
      ])
    })

    it('na prošlom danu njegove obaveze i dalje idu po vremenu', () => {
      const own = [task('bez', '2027-01-13'), timed('u 18', '18:00', '2027-01-13'), timed('u 7', '07:00', '2027-01-13')]
      expect(ids(orderEntries(own, [event('u podne', '12:00')], '2027-01-13'))).toEqual(['u 7', 'u podne', 'u 18', 'bez'])
    })

    it('kvačica premješta tek kad to dopusti `isDone`', () => {
      const ticked = list.map((t) => (t.id === 'u 9:05' ? { ...t, doneDate: '2027-01-14' } : t))
      const before = ids(orderEntries(list, events, '2027-01-14'))
      expect(ids(orderEntries(ticked, events, '2027-01-14', (t) => t.id !== 'u 9:05' && !!t.doneDate))).toEqual(before)
      expect(ids(orderEntries(ticked, events, '2027-01-14')).slice(-2)).toEqual(['gotova u 8', 'u 9:05'])
    })
  })

  it('zaostala je samo nezavršena s prošlim datumom, i preko ruba mjeseca i godine', () => {
    expect(isOverdue(task('a', '2027-01-31'), '2027-02-01')).toBe(true)
    expect(isOverdue(task('a', '2026-12-31'), '2027-01-01')).toBe(true)
    expect(isOverdue(task('a', '2027-01-14'), '2027-01-14')).toBe(false)
    expect(isOverdue(task('a', '2027-01-15'), '2027-01-14')).toBe(false)
    expect(isOverdue(task('a', '2027-01-10', '2027-01-14'), '2027-01-14')).toBe(false)
    expect(isOverdue(task('a'), '2027-01-14')).toBe(false)
  })

  it('kratki datum pokazuje godinu samo ako je druga', () => {
    expect(formatShort('2027-01-05', '2027-01-14')).toBe('5. 1.')
    expect(formatShort('2026-12-31', '2027-01-14')).toBe('31. 12. 2026.')
    expect(movedMessage(task('a', '2027-02-03'), '2027-01-14')).toBe('Obaveza je sada na danu 3. 2.')
  })
})

it('pozdrav prati doba dana i radi bez imena', () => {
  expect([4, 5, 9, 10, 17, 18].map((h) => greeting(h))).toEqual([
    'Dobra večer', 'Dobro jutro', 'Dobro jutro', 'Dobar dan', 'Dobar dan', 'Dobra večer',
  ])
  expect(greeting(8, 'Ime')).toBe('Dobro jutro, Ime')
})

describe('stupci kategorija', () => {
  it('puni najniži stupac', () => {
    const cards = [{ id: 'a', size: 5 }, { id: 'b', size: 1 }, { id: 'c', size: 1 }, { id: 'd', size: 1 }]
    expect(assignColumns(cards, 2, {})).toEqual({ a: 0, b: 1, c: 1, d: 1 })
  })

  it('kartica ne mijenja stupac kad naraste ili se pojavi nova', () => {
    const next = assignColumns([{ id: 'x', size: 1 }, { id: 'a', size: 1 }, { id: 'b', size: 9 }], 2, { a: 0, b: 1 })
    expect(next).toEqual({ x: 0, a: 0, b: 1 })
  })

  it('pri manjem broju stupaca premješta samo one bez mjesta', () => {
    expect(assignColumns([{ id: 'a', size: 1 }, { id: 'b', size: 1 }], 2, { a: 0, b: 2 })).toEqual({ a: 0, b: 1 })
  })
})
