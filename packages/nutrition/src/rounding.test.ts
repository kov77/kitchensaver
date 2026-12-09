import * as fastCheck from 'fast-check'
import { describe, expect, test } from 'vitest'

import { NutritionInputError } from './errors.js'
import { roundTo } from './rounding.js'

describe('roundTo', () => {
  test('rounds a tie that double arithmetic puts just below half', () => {
    expect(0.5005 * 1000).toBeLessThan(500.5)
    expect(roundTo(0.5005, 3)).toBe(0.501)
    expect(roundTo(45 * 0.7, 0)).toBe(32)
  })

  test('rounds every decimal tie at the fourth decimal up', () => {
    for (let thousandths = 0; thousandths < 10_000; thousandths += 1) {
      const tie = (thousandths * 10 + 5) / 10_000
      expect(roundTo(tie, 3)).toBe((thousandths * 10 + 10) / 10_000)
    }
  })

  test('rounds half away from zero for negative values', () => {
    expect(roundTo(-0.0745, 3)).toBe(-0.075)
    expect(roundTo(-0.5, 0)).toBe(-1)
    expect(roundTo(-0.074444, 3)).toBe(-0.074)
  })

  test('never returns negative zero', () => {
    expect(Object.is(roundTo(-0.0004, 3), 0)).toBe(true)
    expect(Object.is(roundTo(-0, 1), 0)).toBe(true)
  })

  test('keeps a value that is already on the grid', () => {
    expect(roundTo(512, 0)).toBe(512)
    expect(roundTo(31.5, 1)).toBe(31.5)
    expect(roundTo(0.301, 3)).toBe(0.301)
  })

  test('rounds to the requested number of decimals', () => {
    expect(roundTo(512.3333333333333, 0)).toBe(512)
    expect(roundTo(31.449, 1)).toBe(31.4)
    expect(roundTo(31.45, 1)).toBe(31.5)
    expect(roundTo(0.0744444, 3)).toBe(0.074)
  })

  test('stays within half a unit of the last place of the input', () => {
    fastCheck.assert(
      fastCheck.property(
        fastCheck.double({ min: 0, max: 100_000, noNaN: true }),
        fastCheck.integer({ min: 0, max: 3 }),
        (value, decimals) => {
          const half = 0.5 / 10 ** decimals
          expect(
            Math.abs(roundTo(value, decimals) - value),
          ).toBeLessThanOrEqual(half + 1e-6)
        },
      ),
    )
  })

  test('rejects a value that is not finite or too large to round', () => {
    for (const value of [Number.NaN, Infinity, -Infinity, 1e300]) {
      expect(() => roundTo(value, 1)).toThrow(NutritionInputError)
    }
  })
})
