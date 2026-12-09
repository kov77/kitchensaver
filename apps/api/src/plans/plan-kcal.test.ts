import { describe, expect, test } from 'vitest'

import { effectiveTargets, resolveKcalOverride } from './plan-kcal.js'

const goal = {
  mode: 'MANUAL',
  goalType: 'CUSTOM',
  dailyKcal: 2000,
  proteinG: 100,
  fatG: 70,
  carbsG: 243,
  maintenanceKcal: null,
  goalRevision: 1,
} as const

describe('effectiveTargets', () => {
  test('returns the goal unchanged without an override', () => {
    expect(effectiveTargets(goal, null)).toEqual({
      dailyKcal: 2000,
      proteinG: 100,
      fatG: 70,
      carbsG: 243,
    })
  })

  test('scales the macros in proportion to the override', () => {
    expect(effectiveTargets(goal, 1500)).toEqual({
      dailyKcal: 1500,
      proteinG: 75,
      fatG: 53,
      carbsG: 182,
    })
  })

  test('rounds a tie in the scaled macro up', () => {
    expect(
      effectiveTargets({ ...goal, proteinG: 45, fatG: 15, carbsG: 15 }, 1400),
    ).toEqual({ dailyKcal: 1400, proteinG: 32, fatG: 11, carbsG: 11 })
  })

  test('keeps missing macros missing', () => {
    expect(
      effectiveTargets(
        { ...goal, proteinG: null, fatG: null, carbsG: null },
        2500,
      ),
    ).toEqual({
      dailyKcal: 2500,
      proteinG: null,
      fatG: null,
      carbsG: null,
    })
  })
})

describe('resolveKcalOverride', () => {
  const personId = '0198f2a0-0000-7000-8000-000000000001'

  test('stores no confirmation when no warning applies', () => {
    expect(resolveKcalOverride(personId, { dailyKcal: 2200 }, null)).toEqual({
      dailyKcalOverride: 2200,
      kcalWarningConfirmedFor: null,
    })
  })

  test('ignores a stale confirmation when no warning applies', () => {
    expect(
      resolveKcalOverride(
        personId,
        { dailyKcal: 2200, warningConfirmedFor: 3500 },
        null,
      ).kcalWarningConfirmedFor,
    ).toBeNull()
  })

  test('asks again when the confirmation belongs to another value', () => {
    expect(() =>
      resolveKcalOverride(
        personId,
        { dailyKcal: 3600, warningConfirmedFor: 3500 },
        null,
      ),
    ).toThrowError(expect.objectContaining({ code: 'GOAL_KCAL_OUT_OF_RANGE' }))
  })

  test('stores the confirmed value of a warning', () => {
    expect(
      resolveKcalOverride(
        personId,
        { dailyKcal: 3500, warningConfirmedFor: 3500 },
        null,
      ),
    ).toEqual({ dailyKcalOverride: 3500, kcalWarningConfirmedFor: 3500 })
  })

  test('never lets a confirmation bypass the hard minimum', () => {
    expect(() =>
      resolveKcalOverride(
        personId,
        { dailyKcal: 799, warningConfirmedFor: 799 },
        null,
      ),
    ).toThrowError(expect.objectContaining({ code: 'GOAL_KCAL_BELOW_MINIMUM' }))
  })

  test('adds the person to the error details', () => {
    expect(() =>
      resolveKcalOverride(personId, { dailyKcal: 3500 }, null),
    ).toThrowError(
      expect.objectContaining({
        details: expect.objectContaining({ personId, dailyKcal: 3500 }),
      }),
    )
  })
})
