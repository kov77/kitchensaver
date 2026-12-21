import { describe, expect, test } from 'vitest'

import { loadFoodRecords } from './food-dataset.js'
import { loadRecipeRecords } from './recipe-dataset.js'
import { validateRecipe } from './recipe-validation.js'

const MIN_MEAL_KCAL = 150

const MIN_SNACK_KCAL = 80

const MAX_KCAL = 1200

const foods = new Map(
  loadFoodRecords(
    new URL('../../../../data/foods/foods.json', import.meta.url),
  ).map((food) => [food.key, food]),
)
const recipes = loadRecipeRecords(
  new URL('../../../../data/recipes/', import.meta.url).pathname,
)

describe('the committed draft recipes', () => {
  test('are not empty', () => {
    expect(recipes.length).toBeGreaterThanOrEqual(100)
  })

  test('have unique slugs', () => {
    expect(new Set(recipes.map(({ slug }) => slug)).size).toBe(recipes.length)
  })

  test.each(recipes.map((recipe) => [recipe.slug, recipe] as const))(
    '%s passes every automatic check',
    (_slug, recipe) => {
      expect(validateRecipe(recipe, foods).blockers).toEqual([])
    },
  )

  test.each(recipes.map((recipe) => [recipe.slug, recipe] as const))(
    '%s has a plausible energy per serving',
    (_slug, recipe) => {
      const { nutrition } = validateRecipe(recipe, foods)
      const kcal = (nutrition?.totals.kcal ?? 0) / recipe.servings.base

      expect(kcal).toBeGreaterThan(
        recipe.mealType === 'SNACK' ? MIN_SNACK_KCAL : MIN_MEAL_KCAL,
      )
      expect(kcal).toBeLessThan(MAX_KCAL)
    },
  )

  test.each(recipes.map((recipe) => [recipe.slug, recipe] as const))(
    '%s lists the allergens of its unknown composition foods as possible, not as confirmed',
    (_slug, recipe) => {
      const { allergens } = validateRecipe(recipe, foods)

      expect(
        allergens.unverifiedIngredients.length > 0 ||
          allergens.possible.length === 0,
      ).toBe(true)
    },
  )
})
