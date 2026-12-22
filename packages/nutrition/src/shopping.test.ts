import * as fastCheck from 'fast-check'
import { describe, expect, test } from 'vitest'

import { FOOD_LIMITS, FOOD_STATES, SHOPPING_LIMITS } from './constants.js'
import golden from './golden/shopping.json' with { type: 'json' }
import { buildShoppingList } from './shopping.js'
import { codeOf } from './test-support/arbitraries.js'
import { narrow } from './test-support/narrow.js'
import {
  exactGrams,
  shoppingMealsArbitrary,
  shuffledMealsArbitrary,
} from './test-support/shopping-arbitraries.js'
import type { FoodState, ShoppingItem, ShoppingMeal } from './types.js'

interface GoldenIngredient {
  localId: string
  foodKey: string
  foodRevision: number
  name: string
  form: string
  grams: number
  required: boolean
}

interface GoldenMeal {
  mealId: string
  recipeServings: number
  servingsNeeded: number
  ingredients: GoldenIngredient[]
}

interface GoldenItem {
  foodKey: string
  form: string
  name: string
  requiredG: number
  optionalG: number
  unmeasured: boolean
  mealIds: string[]
  contributions: {
    mealId: string
    requiredG: number
    optionalG: number
    unmeasured: boolean
  }[]
}

interface GoldenCase {
  name: string
  meals: GoldenMeal[]
  expected: GoldenItem[]
}

function toMeals(meals: readonly GoldenMeal[]): ShoppingMeal[] {
  return meals.map(({ ingredients, ...meal }) => ({
    ...meal,
    ingredients: ingredients.map(({ form, ...ingredient }) => ({
      ...ingredient,
      form: narrow(FOOD_STATES, form),
    })),
  }))
}

const goldenCases: GoldenCase[] = golden.cases

const BASE_INGREDIENT = {
  localId: 'line',
  foodKey: 'food:rice',
  foodRevision: 1,
  name: 'Rice',
  form: 'DRIED',
  grams: 100,
  required: true,
} as const

function oneMeal(overrides: Partial<ShoppingMeal> = {}): ShoppingMeal {
  return {
    mealId: 'm1',
    servingsNeeded: 2,
    recipeServings: 2,
    ingredients: [BASE_INGREDIENT],
    ...overrides,
  }
}

const ROUNDING_STEP_G = 0.05

const SPLIT_ROUNDING_STEPS = 3

function byKey(items: readonly ShoppingItem[]) {
  return new Map(
    items.map((item) => [JSON.stringify([item.foodKey, item.form]), item]),
  )
}

describe('buildShoppingList', () => {
  test.each(goldenCases)('$name', ({ meals, expected }) => {
    expect(buildShoppingList(toMeals(meals))).toEqual(expected)
  })

  test('does not change its input', () => {
    const meals = [oneMeal()]
    const before = structuredClone(meals)

    buildShoppingList(meals)

    expect(meals).toEqual(before)
  })

  test('accepts the largest allowed grams and servings', () => {
    const [item] = buildShoppingList([
      oneMeal({
        servingsNeeded: SHOPPING_LIMITS.maxServingsNeeded,
        recipeServings: SHOPPING_LIMITS.maxServingsNeeded,
        ingredients: [
          { ...BASE_INGREDIENT, grams: FOOD_LIMITS.maxIngredientGrams },
        ],
      }),
    ])

    expect(item?.requiredG).toBe(FOOD_LIMITS.maxIngredientGrams)
  })

  test('accepts the largest amount one line can reach after scaling', () => {
    const [item] = buildShoppingList([
      oneMeal({
        servingsNeeded: SHOPPING_LIMITS.maxServingsNeeded,
        recipeServings: 1,
        ingredients: [
          { ...BASE_INGREDIENT, grams: FOOD_LIMITS.maxIngredientGrams },
        ],
      }),
    ])

    expect(item?.requiredG).toBe(
      FOOD_LIMITS.maxIngredientGrams * SHOPPING_LIMITS.maxServingsNeeded,
    )
  })
})

describe('buildShoppingList refuses input outside the model', () => {
  test.each([
    ['a repeated meal id', [oneMeal(), oneMeal()]],
    ['a blank meal id', [oneMeal({ mealId: ' ' })]],
    ['zero servings needed', [oneMeal({ servingsNeeded: 0 })]],
    ['negative servings needed', [oneMeal({ servingsNeeded: -1 })]],
    [
      'servings needed that is not a number',
      [oneMeal({ servingsNeeded: NaN })],
    ],
    [
      'servings needed above the limit',
      [oneMeal({ servingsNeeded: SHOPPING_LIMITS.maxServingsNeeded + 1 })],
    ],
    [
      'servings needed that is infinite',
      [oneMeal({ servingsNeeded: Infinity })],
    ],
    ['zero recipe servings', [oneMeal({ recipeServings: 0 })]],
    [
      'recipe servings that is not a number',
      [oneMeal({ recipeServings: NaN })],
    ],
    ['a cooking without ingredients', [oneMeal({ ingredients: [] })]],
    ['fractional recipe servings', [oneMeal({ recipeServings: 1.5 })]],
    [
      'a repeated ingredient id in one recipe',
      [oneMeal({ ingredients: [BASE_INGREDIENT, BASE_INGREDIENT] })],
    ],
    [
      'a blank ingredient id',
      [oneMeal({ ingredients: [{ ...BASE_INGREDIENT, localId: '' }] })],
    ],
    [
      'a blank food key',
      [oneMeal({ ingredients: [{ ...BASE_INGREDIENT, foodKey: '' }] })],
    ],
    [
      'a blank name',
      [oneMeal({ ingredients: [{ ...BASE_INGREDIENT, name: '  ' }] })],
    ],
    [
      'an ingredient that does not say whether it is required',
      [
        oneMeal({
          ingredients: [{ ...BASE_INGREDIENT, required: JSON.parse('null') }],
        }),
      ],
    ],
    [
      'a bad second ingredient after a good one',
      [
        oneMeal({
          ingredients: [
            BASE_INGREDIENT,
            { ...BASE_INGREDIENT, localId: 'second', foodKey: '' },
          ],
        }),
      ],
    ],
    [
      'a food revision below one',
      [oneMeal({ ingredients: [{ ...BASE_INGREDIENT, foodRevision: 0 }] })],
    ],
  ])('%s', (_name, meals) => {
    expect(codeOf(() => buildShoppingList(meals))).toBe(
      'SHOPPING_INPUT_INVALID',
    )
  })

  test('an unknown food state', () => {
    const storedForm: FoodState = JSON.parse('"MELTED"')
    const meals = [
      oneMeal({ ingredients: [{ ...BASE_INGREDIENT, form: storedForm }] }),
    ]

    expect(codeOf(() => buildShoppingList(meals))).toBe(
      'SHOPPING_INPUT_INVALID',
    )
  })

  test.each([
    ['negative grams', -1, 'GRAMS_OUT_OF_RANGE'],
    ['grams above the ingredient limit', 5001, 'GRAMS_OUT_OF_RANGE'],
    ['grams that is not a number', NaN, 'GRAMS_NOT_FINITE'],
    ['infinite grams', Infinity, 'GRAMS_NOT_FINITE'],
  ])('%s', (_name, grams, code) => {
    const meals = [oneMeal({ ingredients: [{ ...BASE_INGREDIENT, grams }] })]

    expect(codeOf(() => buildShoppingList(meals))).toBe(code)
  })
})

describe('buildShoppingList properties', () => {
  test('the order of cookings and lines never changes the list', () => {
    fastCheck.assert(
      fastCheck.property(shuffledMealsArbitrary, ({ meals, shuffled }) => {
        expect(buildShoppingList(shuffled)).toEqual(buildShoppingList(meals))
      }),
    )
  })

  test('every food and form appears once, and only when it is used', () => {
    fastCheck.assert(
      fastCheck.property(shoppingMealsArbitrary, (meals) => {
        const used = new Set(
          meals.flatMap(({ ingredients }) =>
            ingredients.map(({ foodKey, form }) =>
              JSON.stringify([foodKey, form]),
            ),
          ),
        )
        const keys = buildShoppingList(meals).map(({ foodKey, form }) =>
          JSON.stringify([foodKey, form]),
        )

        expect(new Set(keys).size).toBe(keys.length)
        expect(new Set(keys)).toEqual(used)
      }),
    )
  })

  test('the list holds the scaled grams of every line, within rounding', () => {
    fastCheck.assert(
      fastCheck.property(shoppingMealsArbitrary, (meals) => {
        const items = buildShoppingList(meals)
        const listed = items.reduce(
          (total, { requiredG, optionalG }) => total + requiredG + optionalG,
          0,
        )

        expect(Math.abs(listed - exactGrams(meals))).toBeLessThanOrEqual(
          ROUNDING_STEP_G * 2 * items.length + 1e-6,
        )
      }),
    )
  })

  test('splitting the cookings in two lists adds up to the whole list', () => {
    fastCheck.assert(
      fastCheck.property(
        shoppingMealsArbitrary,
        fastCheck.nat(5),
        (meals, cut) => {
          const whole = byKey(buildShoppingList(meals))
          const first = byKey(buildShoppingList(meals.slice(0, cut)))
          const second = byKey(buildShoppingList(meals.slice(cut)))

          whole.forEach((item, key) => {
            const parts = [first.get(key), second.get(key)]
            const required = parts.reduce(
              (total, part) => total + (part?.requiredG ?? 0),
              0,
            )
            const optional = parts.reduce(
              (total, part) => total + (part?.optionalG ?? 0),
              0,
            )
            expect(Math.abs(item.requiredG - required)).toBeLessThanOrEqual(
              ROUNDING_STEP_G * SPLIT_ROUNDING_STEPS + 1e-6,
            )
            expect(Math.abs(item.optionalG - optional)).toBeLessThanOrEqual(
              ROUNDING_STEP_G * SPLIT_ROUNDING_STEPS + 1e-6,
            )
          })
        },
      ),
    )
  })

  test('the meal contributions add up to the line, within rounding', () => {
    fastCheck.assert(
      fastCheck.property(shoppingMealsArbitrary, (meals) => {
        buildShoppingList(meals).forEach(
          ({ requiredG, optionalG, mealIds, contributions }) => {
            const tolerance = ROUNDING_STEP_G * (contributions.length + 1)
            const required = contributions.reduce(
              (total, part) => total + part.requiredG,
              0,
            )
            const optional = contributions.reduce(
              (total, part) => total + part.optionalG,
              0,
            )

            expect(contributions.map(({ mealId }) => mealId)).toEqual(mealIds)
            expect(Math.abs(requiredG - required)).toBeLessThanOrEqual(
              tolerance + 1e-6,
            )
            expect(Math.abs(optionalG - optional)).toBeLessThanOrEqual(
              tolerance + 1e-6,
            )
          },
        )
      }),
    )
  })

  test('a meal contribution is unmeasured when its own line has no amount', () => {
    fastCheck.assert(
      fastCheck.property(shoppingMealsArbitrary, (meals) => {
        buildShoppingList(meals).forEach(({ foodKey, form, contributions }) => {
          contributions.forEach(({ mealId, unmeasured }) => {
            const ownLines = meals
              .filter((meal) => meal.mealId === mealId)
              .flatMap(({ ingredients }) => ingredients)
              .filter((line) => line.foodKey === foodKey && line.form === form)
            if (ownLines.some(({ grams }) => grams === 0)) {
              expect(unmeasured).toBe(true)
            }
          })
        })
      }),
    )
  })

  test('a cooking counted twice is always refused', () => {
    fastCheck.assert(
      fastCheck.property(
        shoppingMealsArbitrary.filter((meals) => meals.length > 0),
        (meals) => {
          const doubled = [...meals, ...meals.slice(0, 1)]

          expect(codeOf(() => buildShoppingList(doubled))).toBe(
            'SHOPPING_INPUT_INVALID',
          )
        },
      ),
    )
  })

  test('amounts are never negative, and unmeasured means no amount to show', () => {
    fastCheck.assert(
      fastCheck.property(shoppingMealsArbitrary, (meals) => {
        const lines = meals.flatMap(({ ingredients }) => ingredients)
        const linesOf = ({ foodKey, form }: ShoppingItem) =>
          lines.filter((line) => line.foodKey === foodKey && line.form === form)

        buildShoppingList(meals).forEach((item) => {
          expect(item.requiredG).toBeGreaterThanOrEqual(0)
          expect(item.optionalG).toBeGreaterThanOrEqual(0)
          const own = linesOf(item)
          if (own.some(({ grams }) => grams === 0)) {
            expect(item.unmeasured).toBe(true)
          }
          if (!item.unmeasured) {
            if (own.some(({ required }) => required)) {
              expect(item.requiredG).toBeGreaterThan(0)
            }
            if (own.some(({ required }) => !required)) {
              expect(item.optionalG).toBeGreaterThan(0)
            }
          }
        })
      }),
    )
  })
})
