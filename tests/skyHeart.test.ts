import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isHintDue, keyFrom, nextMessage, unseal, type Sealed, type Shown } from '../src/domain/skyHeart'
import { FAKE, seal } from './seal'

describe('šifrirani zapis', () => {
  it('otvara ga samo točna riječ, bez obzira na velika slova i razmake na rubovima', async () => {
    const sealed = await seal()
    for (const word of ['Probna', '  pROBNA ', 'probna\n']) expect(await unseal(await keyFrom(word, sealed), sealed), word).toEqual(FAKE)
    for (const word of ['', 'Probn', 'Pro bna', 'Proba']) expect(await unseal(await keyFrom(word, sealed), sealed), word).toBeUndefined()
  })

  it('ključ starog zapisa i oštećen ključ ne otvaraju novi', async () => {
    const [old, sealed] = [await seal(), await seal()]
    expect(await unseal(await keyFrom('Probna', old), sealed)).toBeUndefined()
    expect(await unseal('nije ključ', sealed)).toBeUndefined()
  })

  it('u objavu idu samo sol, vektor i šifrirani podaci, uz mnogo ponavljanja', () => {
    const sealed = JSON.parse(readFileSync('public/nebo.json', 'utf8')) as Sealed
    expect(Object.keys(sealed)).toEqual(['iterations', 'salt', 'iv', 'data'])
    expect(sealed.iterations).toBeGreaterThanOrEqual(1_000_000)
    expect(atob(sealed.salt)).toHaveLength(16)
    expect(atob(sealed.iv)).toHaveLength(12)
  })
})

it('poruke idu redom, jedna dnevno, i ponavljaju se tek kad se prikažu sve', () => {
  let shown: Shown = {}
  const seen: number[] = []
  for (const day of ['2027-01-14', '2027-01-15', '2027-01-20', '2027-01-21']) {
    const first = nextMessage(shown, day, 3)
    expect(first.again).toBe(false)
    shown = { day, index: first.index }
    expect(nextMessage(shown, day, 3)).toEqual({ index: first.index, again: true })
    seen.push(first.index)
  }
  expect(seen).toEqual([0, 1, 2, 0])
})

it('rečenica uz pozdrav dolazi nakon dva dana, od 18 sati', () => {
  expect(isHintDue('2027-01-12', '2027-01-14', 17)).toBe(false)
  expect(isHintDue('2027-01-12', '2027-01-14', 18)).toBe(true)
  expect(isHintDue('2027-01-13', '2027-01-14', 23)).toBe(false)
  expect(isHintDue('2026-12-30', '2027-01-14', 19)).toBe(true)
  expect(isHintDue(undefined, '2027-01-14', 20)).toBe(false)
})
