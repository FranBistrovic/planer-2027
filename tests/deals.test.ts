import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/data/db'
import { deleteDeal, saveDeal, setDealDone } from '../src/data/deals'
import type { Deal } from '../src/data/types'
import { categoryLooks, itemsByDay } from '../src/domain/calendar'
import { doneDeals, dueText, openDeals, suggestedPeople } from '../src/domain/deals'

const deal = (id: string, fields: Partial<Deal> = {}): Deal => ({ id, kind: 'mine', title: id, createdAt: 1, updatedAt: 1, ...fields })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

it('prvi su s najbližim rokom, zatim bez roka; ispunjeni zasebno, zadnji prvi', () => {
  const all = [deal('bez'), deal('kasni', { dueDate: '2027-03-01' }), deal('skori', { dueDate: '2027-01-02' }), deal('i1', { doneDate: '2027-01-01' }), deal('i2', { doneDate: '2027-01-05' })]
  expect(openDeals(all).map((d) => d.id)).toEqual(['skori', 'kasni', 'bez'])
  expect(doneDeals(all).map((d) => d.id)).toEqual(['i2', 'i1'])
  expect(['2027-01-14', '2027-01-13', '2027-01-15'].map((d) => dueText(d, '2027-01-14'))).toEqual(['rok je danas', 'rok je prošao', 'rok 15. 1.'])
})

it('ranija imena: jednom, zadnja prva, prema upisanom', () => {
  const all = [deal('a', { person: 'Đurđa' }), deal('b', { person: 'Vito', createdAt: 2 }), deal('c', { person: 'đurđa', createdAt: 3 })]
  expect(suggestedPeople(all, '')).toEqual(['đurđa', 'Vito'])
  expect(suggestedPeople(all, 'durd')).toEqual(['đurđa'])
  expect(suggestedPeople(all, 'Vito')).toEqual([])
})

it('spremanje, ispunjeno i brisanje mogu se poništiti', async () => {
  const undoAdd = await saveDeal(undefined, { kind: 'both', title: 'Izlet', person: '', dueDate: '2027-01-20', note: undefined })
  const [first] = await db.deals.toArray()
  expect(first).toEqual({ id: expect.any(String), kind: 'both', title: 'Izlet', dueDate: '2027-01-20', createdAt: expect.any(Number), updatedAt: expect.any(Number) })
  const undoEdit = await saveDeal(first.id, { kind: 'mine', title: 'Drugi', person: 'Vito', dueDate: undefined })
  expect((await db.deals.get(first.id))).not.toHaveProperty('dueDate')
  await undoEdit()
  const undoDone = await setDealDone(first.id, '2027-01-14')
  expect(await db.deals.get(first.id)).toMatchObject({ title: 'Izlet', doneDate: '2027-01-14' })
  await undoDone()
  expect(await db.deals.get(first.id)).not.toHaveProperty('doneDate')
  const undoDelete = await deleteDeal(first.id)
  expect(await db.deals.count()).toBe(0)
  await undoDelete()
  expect(await db.deals.get(first.id)).toMatchObject({ title: 'Izlet', dueDate: '2027-01-20' })
  await undoAdd()
  expect(await db.deals.count()).toBe(0)
  await expect(saveDeal(undefined, { kind: 'mine', title: '  ' })).rejects.toThrow()
})

it('u kalendaru je samo na dan roka, s izgledom svoje vrste', () => {
  const days = itemsByDay([], [], [], '2027-01-01', '2027-01-31', [deal('d', { kind: 'theirs', dueDate: '2027-01-20' }), deal('x', { dueDate: '2027-02-01' }), deal('y')])
  expect([...days]).toMatchObject([['2027-01-20', [{ key: 'd', kind: 'deal' }]]])
  expect(categoryLooks([]).get(days.get('2027-01-20')![0].categoryId)).toMatchObject({ name: 'Dogovor, obećano mi je', icon: 'gift' })
})
