import * as fastCheck from 'fast-check'
import { describe, expect, test } from 'vitest'

import { DEFAULT_MEAL_SHARES, MEAL_TYPES, PORTION_LIMITS } from './constants.js'
import { NutritionInputError } from './errors.js'
import golden from './golden/portions.json' with { type: 'json' }
import { planPersonPortion, validateMealShares } from './portions.js'
import { codeOf } from './test-support/arbitraries.js'
import type { MealShares, MealType } from './types.js'

interface GoldenCase {
  name: string
  request: {
    dailyKcal: number
    mealType: string
    recipeKcalPerServing: number
    mealShares?: MealShares
  }
  expected: {
    factor: number
    kcal: number
    targetKcal: number
    bound: string | null
  }
}

function toMealType(value: string): MealType {
  const mealType = MEAL_TYPES.find((known) => known === value)
  if (mealType) return mealType
  throw new Error(`Unknown meal type ${value}`)
}

const goldenCases: GoldenCase[] = golden.cases

const mealTypeArbitrary = fastCheck.constantFrom(...MEAL_TYPES)
const kcalArbitrary = fastCheck.double({
  min: 100,
  max: 6000,
  noNaN: true,
  noDefaultInfinity: true,
})

describe('default meal shares', () => {
  test('add up to one and pass validation', () => {
    const sum = MEAL_TYPES.reduce(
      (total, mealType) => total + DEFAULT_MEAL_SHARES[mealType],
      0,
    )

    expect(sum).toBeCloseTo(1, 10)
    expect(() => validateMealShares(DEFAULT_MEAL_SHARES)).not.toThrow()
  })
})

describe('planPersonPortion', () => {
  test.each(goldenCases)('$name', ({ request, expected }) => {
    const result = planPersonPortion({
      ...request,
      mealType: toMealType(request.mealType),
    })

    expect(result).toMatchObject({
      status: 'ESTIMATED',
      factor: expected.factor,
      bound: expected.bound,
    })
    if (result.status !== 'ESTIMATED') throw new Error('Expected an estimate')
    expect(result.kcal).toBeCloseTo(expected.kcal, 6)
    expect(result.targetKcal).toBeCloseTo(expected.targetKcal, 6)
  })

  test('has no estimate without a daily goal', () => {
    expect(
      planPersonPortion({
        dailyKcal: null,
        mealType: 'DINNER',
        recipeKcalPerServing: 500,
      }),
    ).toEqual({ status: 'UNAVAILABLE', reason: 'GOAL_MISSING' })
  })

  test.each([null, 0])(
    'has no estimate for a recipe energy of %s',
    (recipeKcalPerServing) => {
      expect(
        planPersonPortion({
          dailyKcal: 2000,
          mealType: 'DINNER',
          recipeKcalPerServing,
        }),
      ).toEqual({ status: 'UNAVAILABLE', reason: 'RECIPE_KCAL_UNKNOWN' })
    },
  )

  test.each([Number.NaN, Number.POSITIVE_INFINITY, -1])(
    'rejects a daily goal of %s',
    (dailyKcal) => {
      expect(
        codeOf(() =>
          planPersonPortion({
            dailyKcal,
            mealType: 'DINNER',
            recipeKcalPerServing: 500,
          }),
        ),
      ).toBe('PORTION_INPUT_INVALID')
    },
  )

  test.each([Number.NaN, Number.POSITIVE_INFINITY, -5])(
    'rejects a recipe energy of %s',
    (recipeKcalPerServing) => {
      expect(
        codeOf(() =>
          planPersonPortion({
            dailyKcal: 2000,
            mealType: 'DINNER',
            recipeKcalPerServing,
          }),
        ),
      ).toBe('PORTION_INPUT_INVALID')
    },
  )

  test('rejects shares that do not add up to one', () => {
    expect(() =>
      planPersonPortion({
        dailyKcal: 2000,
        mealType: 'DINNER',
        recipeKcalPerServing: 500,
        mealShares: { BREAKFAST: 0.3, LUNCH: 0.3, DINNER: 0.3, SNACK: 0.3 },
      }),
    ).toThrow(NutritionInputError)
  })

  test.each([
    { BREAKFAST: 0, LUNCH: 0.45, DINNER: 0.45, SNACK: 0.1 },
    { BREAKFAST: -0.1, LUNCH: 0.5, DINNER: 0.5, SNACK: 0.1 },
    { BREAKFAST: Number.NaN, LUNCH: 0.4, DINNER: 0.4, SNACK: 0.2 },
  ])('rejects the shares %j', (shares) => {
    expect(codeOf(() => validateMealShares(shares))).toBe('MEAL_SHARES_INVALID')
  })

  test('a larger daily goal never gives a smaller portion', () => {
    fastCheck.assert(
      fastCheck.property(
        mealTypeArbitrary,
        kcalArbitrary,
        kcalArbitrary,
        kcalArbitrary,
        (mealType, first, second, recipeKcalPerServing) => {
          const [low, high] = [first, second].sort((a, b) => a - b)
          const small = planPersonPortion({
            dailyKcal: low ?? 0,
            mealType,
            recipeKcalPerServing,
          })
          const large = planPersonPortion({
            dailyKcal: high ?? 0,
            mealType,
            recipeKcalPerServing,
          })
          if (small.status !== 'ESTIMATED' || large.status !== 'ESTIMATED') {
            return false
          }
          return large.factor >= small.factor
        },
      ),
    )
  })

  test('the factor stays inside the limits and on the step', () => {
    fastCheck.assert(
      fastCheck.property(
        mealTypeArbitrary,
        kcalArbitrary,
        kcalArbitrary,
        (mealType, dailyKcal, recipeKcalPerServing) => {
          const result = planPersonPortion({
            dailyKcal,
            mealType,
            recipeKcalPerServing,
          })
          if (result.status !== 'ESTIMATED') return false
          const { minFactor, maxFactor, step } = PORTION_LIMITS
          const onStep =
            Math.abs(result.factor / step - Math.round(result.factor / step)) <
            1e-9
          return (
            result.factor >= minFactor &&
            result.factor <= maxFactor &&
            onStep &&
            Number.isFinite(result.kcal) &&
            Number.isFinite(result.deviationRatio)
          )
        },
      ),
    )
  })

  test('a bound is reported only when the wish was cut', () => {
    fastCheck.assert(
      fastCheck.property(
        mealTypeArbitrary,
        kcalArbitrary,
        kcalArbitrary,
        (mealType, dailyKcal, recipeKcalPerServing) => {
          const result = planPersonPortion({
            dailyKcal,
            mealType,
            recipeKcalPerServing,
          })
          if (result.status !== 'ESTIMATED') return false
          const wanted = result.targetKcal / recipeKcalPerServing
          const expected =
            wanted < PORTION_LIMITS.minFactor
              ? 'MIN'
              : wanted > PORTION_LIMITS.maxFactor
                ? 'MAX'
                : null
          return result.bound === expected
        },
      ),
    )
  })
})
