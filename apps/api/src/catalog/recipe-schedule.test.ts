import { describe, expect, test } from 'vitest'

import type { RecipeRecord } from './recipe-record.schema.js'
import { scheduleSteps } from './recipe-schedule.js'

type Step = RecipeRecord['steps'][number]

function step(overrides: Partial<Step> & Pick<Step, 'id' | 'n'>): Step {
  return {
    phase: 'COOK',
    attended: true,
    durationMinutes: 5,
    after: [],
    uses: [],
    ingredients: [],
    text: { en: 'Do it.' },
    ...overrides,
  }
}

describe('scheduleSteps', () => {
  test('attended steps run one after another', () => {
    const result = scheduleSteps([
      step({ id: 'a', n: 1, durationMinutes: 10 }),
      step({ id: 'b', n: 2, durationMinutes: 5 }),
    ])

    expect(result.totalMinutes).toBe(15)
    expect(result.activeMinutes).toBe(15)
    expect(result.unattendedMinutes).toBe(0)
  })

  test('an unattended step runs while the cook does other work', () => {
    const result = scheduleSteps([
      step({ id: 'rice', n: 1, attended: false, durationMinutes: 20 }),
      step({ id: 'chop', n: 2, durationMinutes: 8 }),
      step({ id: 'fry', n: 3, durationMinutes: 6 }),
    ])

    expect(result.totalMinutes).toBe(20)
    expect(result.activeMinutes).toBe(14)
    expect(result.unattendedMinutes).toBe(20)
  })

  test('a step waits for the steps it depends on', () => {
    const result = scheduleSteps([
      step({ id: 'soak', n: 1, attended: false, durationMinutes: 480 }),
      step({ id: 'prep', n: 2, durationMinutes: 5 }),
      step({ id: 'eat', n: 3, durationMinutes: 2, after: ['soak', 'prep'] }),
    ])

    expect(result.totalMinutes).toBe(482)
    expect(result.starts['eat']).toBe(480)
  })

  test('the total time is never shorter than the active time', () => {
    const result = scheduleSteps([
      step({ id: 'a', n: 1, durationMinutes: 7 }),
      step({
        id: 'b',
        n: 2,
        attended: false,
        durationMinutes: 3,
        after: ['a'],
      }),
      step({ id: 'c', n: 3, durationMinutes: 4 }),
    ])

    expect(result.totalMinutes).toBeGreaterThanOrEqual(result.activeMinutes)
  })

  test('counts overlapping burner use', () => {
    const result = scheduleSteps([
      step({
        id: 'rice',
        n: 1,
        attended: false,
        durationMinutes: 20,
        uses: ['burner'],
      }),
      step({ id: 'fry', n: 2, durationMinutes: 6, uses: ['burner'] }),
    ])

    expect(result.maxBurnerConcurrency).toBe(2)
  })

  test('does not count steps that only touch each other at one moment', () => {
    const result = scheduleSteps([
      step({ id: 'a', n: 1, durationMinutes: 5, uses: ['burner'] }),
      step({
        id: 'b',
        n: 2,
        durationMinutes: 5,
        uses: ['burner'],
        after: ['a'],
      }),
    ])

    expect(result.maxBurnerConcurrency).toBe(1)
  })

  test('an empty list has no time', () => {
    expect(scheduleSteps([]).totalMinutes).toBe(0)
  })
})
