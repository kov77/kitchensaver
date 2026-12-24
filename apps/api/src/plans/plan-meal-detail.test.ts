import type {
  CheckedIngredient,
  CheckReason,
  SharedMealParticipantResult,
} from '@kitchensaver/nutrition'
import { describe, expect, test } from 'vitest'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import {
  findLabelCheckFoodKeys,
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
  reasons: CheckReason[] = [],
): SharedMealParticipantResult {
  return {
    personId: PERSON_ID,
    result: {
      verdict,
      reasons,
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

describe('findLabelCheckFoodKeys', () => {
  const brandDependent: CheckedIngredient = {
    id: 'line-pesto',
    names: ['pesto'],
    foodKey: 'food:pesto',
    foodRevision: 1,
    allergenMetadata: {
      status: 'UNKNOWN',
      reason: 'BRAND_DEPENDENT',
      possibleAllergens: [{ code: 'MILK', basis: 'TYPICAL_FORMULATION' }],
    },
  }
  const dataGap: CheckedIngredient = {
    id: 'line-spice',
    names: ['spice'],
    foodKey: 'food:spice',
    foodRevision: 1,
    allergenMetadata: {
      status: 'UNKNOWN',
      reason: 'DATA_GAP',
      possibleAllergens: [],
    },
  }
  const recipe = { checked: { ingredients: [brandDependent, dataGap] } }
  const unverified = (ingredientId: string): CheckReason => ({
    code: 'INGREDIENT_COMPOSITION_UNVERIFIED',
    ingredientId,
  })

  function labelKeys(check: SharedMealParticipantResult) {
    return findLabelCheckFoodKeys({
      recipe,
      participantIds: [PERSON_ID],
      checks: new Map([[PERSON_ID, check]]),
    })
  }

  test('names a brand-dependent food that a person waits for', () => {
    const check = checkOf('NEEDS_VERIFICATION', [
      unverified(brandDependent.id),
      unverified(dataGap.id),
    ])

    expect(labelKeys(check)).toEqual(new Set(['food:pesto']))
  })

  test('names nothing when nobody waits for the food', () => {
    expect(labelKeys(checkOf('NO_KNOWN_CONFLICT'))).toEqual(new Set())
    expect(
      labelKeys(checkOf('NEEDS_VERIFICATION', [unverified(dataGap.id)])),
    ).toEqual(new Set())
  })

  test('names nothing when the meal is blocked, a label cannot clear it', () => {
    const check = checkOf('BLOCKED', [
      { code: 'ALLERGEN_PRESENT', ingredientId: dataGap.id },
      unverified(brandDependent.id),
    ])

    expect(labelKeys(check)).toEqual(new Set())
  })

  test('names nothing when another person is blocked from the meal', () => {
    const otherPersonId = '0196d1a0-0000-7000-8000-000000000002'
    const blocked = checkOf('BLOCKED', [
      { code: 'ALLERGEN_PRESENT', ingredientId: dataGap.id },
    ])

    expect(
      findLabelCheckFoodKeys({
        recipe,
        participantIds: [PERSON_ID, otherPersonId],
        checks: new Map([
          [
            PERSON_ID,
            checkOf('NEEDS_VERIFICATION', [unverified(brandDependent.id)]),
          ],
          [otherPersonId, { ...blocked, personId: otherPersonId }],
        ]),
      }),
    ).toEqual(new Set())
  })

  test('names every brand-dependent food of a meal that nobody was checked for', () => {
    expect(
      findLabelCheckFoodKeys({ recipe, participantIds: [], checks: new Map() }),
    ).toEqual(new Set(['food:pesto']))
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
