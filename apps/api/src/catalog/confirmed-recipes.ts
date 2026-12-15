import {
  applyProductConfirmations,
  type CandidateRecipe,
  type ProductConfirmation,
} from '@kitchensaver/nutrition'

import type { MealRecipe } from './meal-recipe.js'
import type { PlanningRecipe } from './planning-recipes.js'

function confirmIngredients(
  recipe: CandidateRecipe,
  confirmations: readonly ProductConfirmation[],
  now: Date,
): CandidateRecipe {
  return {
    ...recipe,
    ingredients: applyProductConfirmations(
      recipe.ingredients,
      confirmations,
      now,
    ),
  }
}

export function confirmPlanningRecipe(
  planningRecipe: PlanningRecipe,
  confirmations: readonly ProductConfirmation[],
  now: Date,
): PlanningRecipe {
  return {
    ...planningRecipe,
    recipe: confirmIngredients(planningRecipe.recipe, confirmations, now),
  }
}

export function confirmPlanningRecipes(
  recipes: readonly PlanningRecipe[],
  confirmations: readonly ProductConfirmation[],
  now: Date,
): PlanningRecipe[] {
  return recipes.map((recipe) =>
    confirmPlanningRecipe(recipe, confirmations, now),
  )
}

export function confirmMealRecipe(
  recipe: MealRecipe,
  confirmations: readonly ProductConfirmation[],
  now: Date,
): MealRecipe {
  return {
    ...recipe,
    checked: confirmIngredients(recipe.checked, confirmations, now),
  }
}
