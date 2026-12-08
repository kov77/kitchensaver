import * as fastCheck from 'fast-check'

import { FOOD_STATES } from '../constants.js'
import type { ShoppingIngredient, ShoppingMeal } from '../types.js'

const FOOD_NAMES = new Map([
  ['food:apple', 'Apple'],
  ['food:bread', 'Bread'],
  ['food:chicken', 'Chicken'],
])

const ingredientArbitrary = fastCheck
  .record({
    foodKey: fastCheck.constantFrom(...FOOD_NAMES.keys()),
    form: fastCheck.constantFrom(...FOOD_STATES),
    grams: fastCheck
      .integer({ min: 0, max: 500_000 })
      .map((cents) => cents / 100),
    required: fastCheck.boolean(),
  })
  .map(({ foodKey, ...rest }): Omit<ShoppingIngredient, 'localId'> => ({
    foodKey,
    foodRevision: 1,
    name: FOOD_NAMES.get(foodKey) ?? '',
    ...rest,
  }))

const mealArbitrary = fastCheck
  .record({
    recipeServings: fastCheck.integer({ min: 1, max: 24 }),
    quarterServings: fastCheck.integer({ min: 2, max: 176 }),
    ingredients: fastCheck.array(ingredientArbitrary, {
      minLength: 1,
      maxLength: 6,
    }),
  })
  .map(({ recipeServings, quarterServings, ingredients }) => ({
    recipeServings,
    servingsNeeded: quarterServings / 4,
    ingredients: ingredients.map((ingredient, index) => ({
      ...ingredient,
      localId: `line-${index}`,
    })),
  }))

export const shoppingMealsArbitrary = fastCheck
  .array(mealArbitrary, { maxLength: 5 })
  .map((meals): ShoppingMeal[] =>
    meals.map((meal, index) => ({ ...meal, mealId: `meal-${index}` })),
  )

export const shuffledMealsArbitrary = shoppingMealsArbitrary.chain((meals) =>
  fastCheck
    .shuffledSubarray(meals, {
      minLength: meals.length,
      maxLength: meals.length,
    })
    .map((shuffled) => ({
      meals,
      shuffled: shuffled.map((meal) => ({
        ...meal,
        ingredients: [...meal.ingredients].reverse(),
      })),
    })),
)

export function exactGrams(meals: readonly ShoppingMeal[]) {
  return meals
    .flatMap(({ servingsNeeded, recipeServings, ingredients }) =>
      ingredients.map(({ grams }) => (grams * servingsNeeded) / recipeServings),
    )
    .reduce((total, grams) => total + grams, 0)
}
