import type { SharedMealParticipantResult } from '@kitchensaver/nutrition'
import { describe, expect, test } from 'vitest'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import {
  portionMacros,
  reviewMeal,
  roundPerServing,
  roundPortionTotals,
  roundRatio,
  scaleAmount,
  scaleGrams,
} from './plan-meal-detail.js'

const PERSON_ID = '0196d1a0-0000-7000-8000-000000000001'

function checkOf(
  verdict: SharedMealParticipantResult['result']['verdict'],
): SharedMealParticipantResult {
  return {
    personId: PERSON_ID,
    result: {
      verdict,
      reasons: [],
      badge: {
        allergens: [],
        mayContainAllergens: [],
        possibleAllergens: [],
        unverifiedIngredientIds: [],
      },
    },
  }
}

function recipeWith(status: MealRecipe['status'] = 'PUBLISHED') {
  return { status, checked: { ingredients: [] } }
}

function review(overrides: Partial<Parameters<typeof reviewMeal>[0]> = {}) {
  return reviewMeal({
    planStatus: 'SAVED',
    recipe: recipeWith(),
    participantIds: [PERSON_ID],
    checks: new Map([[PERSON_ID, checkOf('NO_KNOWN_CONFLICT')]]),
    extraPortions: 0,
    ...overrides,
  })
}

describe('scaleGrams', () => {
  test.each([
    [100, 1, 100],
    [100, 1.5, 150],
    [33.3, 3, 99.9],
    [100, 0.25, 25],
    [0, 3, 0],
    [1, 0.04, 0],
  ])('%s g at scale %s is %s g', (grams, scale, expected) => {
    expect(scaleGrams(grams, scale)).toBe(expected)
  })
})

describe('scaleAmount', () => {
  test('keeps a missing amount missing', () => {
    expect(scaleAmount(null, 2)).toBeNull()
  })

  test('rounds to three decimals', () => {
    expect(scaleAmount(0.333, 1.5)).toBe(0.5)
    expect(scaleAmount(1, 1 / 3)).toBe(0.333)
  })
})

describe('portionMacros', () => {
  test('multiplies the macros of one serving by the factor', () => {
    expect(
      portionMacros({ kcal: 500, proteinG: 30, fatG: 15, carbsG: 50 }, 1.25),
    ).toEqual({ proteinG: 37.5, fatG: 18.8, carbsG: 62.5 })
  })

  test('gives nulls when the recipe has no nutrition or a value is missing', () => {
    expect(portionMacros(null, 1)).toEqual({
      proteinG: null,
      fatG: null,
      carbsG: null,
    })
    expect(
      portionMacros({ kcal: 500, proteinG: null, fatG: 15, carbsG: 50 }, 1),
    ).toMatchObject({ proteinG: null, fatG: 15 })
  })
})

describe('reviewMeal', () => {
  test('needs no review when everybody has no known conflict', () => {
    expect(review()).toEqual({ required: false, reasons: [], warnings: [] })
  })

  test.each([
    ['BLOCKED', 'BLOCKED_BY_RESTRICTION'],
    ['NEEDS_VERIFICATION', 'NEEDS_VERIFICATION'],
  ] as const)('a %s verdict asks for a review', (verdict, code) => {
    expect(
      review({ checks: new Map([[PERSON_ID, checkOf(verdict)]]) }),
    ).toEqual({
      required: true,
      reasons: [{ code, personId: PERSON_ID }],
      warnings: [],
    })
  })

  test('a person without a check asks for a review', () => {
    expect(review({ checks: new Map() }).reasons).toEqual([
      { code: 'PERSON_NOT_CHECKED', personId: PERSON_ID },
    ])
  })

  test('an archived plan always asks for a review and ignores the checks', () => {
    expect(review({ planStatus: 'ARCHIVED', checks: new Map() })).toEqual({
      required: true,
      reasons: [{ code: 'PLAN_ARCHIVED', personId: null }],
      warnings: [],
    })
  })

  test('a recipe that is not published asks for a review', () => {
    expect(review({ recipe: recipeWith('RETIRED') }).reasons).toEqual([
      { code: 'RECIPE_NOT_PUBLISHED', personId: null },
    ])
  })

  test('warns about extra portions and about nobody being checked', () => {
    expect(
      review({ participantIds: [], checks: new Map(), extraPortions: 2 }),
    ).toEqual({
      required: false,
      reasons: [],
      warnings: ['NO_RESTRICTIONS_CHECKED', 'EXTRA_PORTIONS_NOT_CHECKED'],
    })
  })
})

describe('rounding at the output edge', () => {
  test('rounds a tie of the scaled grams up', () => {
    expect(Math.round(0.7 * 1.5 * 10) / 10).toBe(1)
    expect(scaleGrams(0.7, 1.5)).toBe(1.1)
    expect(scaleAmount(0.5005, 1)).toBe(0.501)
  })

  test('rounds the totals of a portion to whole kcal and a ratio of 0.001', () => {
    expect(
      roundPortionTotals({
        kcal: 512.3333333333333,
        targetKcal: 700.5,
        deviationRatio: -0.0744444,
      }),
    ).toEqual({ kcal: 512, targetKcal: 701, deviationRatio: -0.074 })
  })

  test('rounds the nutrition of a serving and keeps unknown values unknown', () => {
    expect(
      roundPerServing({
        kcal: 512.3333333333333,
        proteinG: 31.45,
        fatG: null,
        carbsG: 60.04,
      }),
    ).toEqual({ kcal: 512, proteinG: 31.5, fatG: null, carbsG: 60 })
    expect(roundPerServing(null)).toBeNull()
  })

  test('rounds an optional ratio', () => {
    expect(roundRatio(0.0123456)).toBe(0.012)
    expect(roundRatio(null)).toBeNull()
  })
})
