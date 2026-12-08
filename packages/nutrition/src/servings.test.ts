import { describe, expect, test } from 'vitest'

import { sumServings } from './servings.js'

describe('sumServings', () => {
  test('adds the portion factors and the extra portions', () => {
    expect(sumServings([1, 1.5, 0.75], 2)).toBe(5.25)
  })

  test('counts extra portions alone', () => {
    expect(sumServings([], 3)).toBe(3)
  })
})
