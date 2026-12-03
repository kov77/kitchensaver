import { describe, expect, test } from 'vitest'

import {
  mealTypesSchema,
  planModesSchema,
  timezoneSchema,
} from './plan-config.js'

describe('timezoneSchema', () => {
  test.each([
    'UTC',
    'Europe/Kyiv',
    'America/Argentina/Buenos_Aires',
    'Etc/GMT+3',
  ])('accepts %s', (timezone) => {
    expect(timezoneSchema.safeParse(timezone).success).toBe(true)
  })

  test.each([
    '',
    '+01:00',
    '-05:00',
    'Mars/Base',
    'Europe/Kyiv; DROP',
    ' UTC',
    'a'.repeat(65),
  ])('rejects %j', (timezone) => {
    expect(timezoneSchema.safeParse(timezone).success).toBe(false)
  })
})

describe('mealTypesSchema', () => {
  test('rejects an empty list and duplicates', () => {
    expect(mealTypesSchema.safeParse([]).success).toBe(false)
    expect(mealTypesSchema.safeParse(['DINNER', 'DINNER']).success).toBe(false)
  })

  test('rejects an unknown meal type', () => {
    expect(mealTypesSchema.safeParse(['BRUNCH']).success).toBe(false)
  })
})

describe('planModesSchema', () => {
  test('fills every mode with its default', () => {
    expect(planModesSchema.parse({})).toEqual({
      maxCookingMinutes: null,
      budgetTier: null,
      pantryMode: null,
      macroFit: false,
      variety: false,
      prepAhead: false,
    })
  })

  test('accepts only the documented quick limits', () => {
    expect(planModesSchema.safeParse({ maxCookingMinutes: 30 }).success).toBe(
      true,
    )
    expect(planModesSchema.safeParse({ maxCookingMinutes: 20 }).success).toBe(
      false,
    )
  })

  test('rejects unknown modes', () => {
    expect(planModesSchema.safeParse({ turbo: true }).success).toBe(false)
  })
})
