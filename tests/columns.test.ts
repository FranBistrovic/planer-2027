import { expect, test } from 'vitest'
import { balance } from '../src/features/day/columns'

/** Ponavlja korake kao Početna: svaka prešla kartica smanji lijevi, a poveća desni stupac. */
function settle(left: number, right: number, cards: number[]) {
  let state = { moved: 0, done: false }
  while (!state.done) {
    const passed = cards.slice(0, state.moved).reduce((sum, h) => sum + h, 0)
    state = balance(state.moved, left - passed, right + passed, cards.length)
  }
  return state.moved
}

test('kartice prelaze desno samo dok je lijevi stupac dulji', () => {
  expect(settle(480, 480, [160, 130, 130])).toBe(0)
  expect(settle(440, 480, [160, 130, 130])).toBe(0)
  // Prelazak zbog kojeg bi desni stupac postao predug vraća se.
  expect(settle(650, 480, [160, 130, 130])).toBe(0)
  expect(settle(1000, 480, [160, 130, 130])).toBe(1)
  expect(settle(1100, 480, [160, 130, 130])).toBe(2)
  expect(settle(2000, 480, [160, 130, 130])).toBe(3)
})
