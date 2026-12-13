import type { ShoppingIngredient } from '@kitchensaver/nutrition'

import type { Prisma } from '../generated/prisma/client.js'
import type { SHOPPING_RECIPE_ARGS } from './constants.js'

export type ShoppingRecipeRow = Prisma.RecipeVersionGetPayload<
  typeof SHOPPING_RECIPE_ARGS
>

export interface ShoppingRecipe {
  servings: number
  ingredients: ShoppingIngredient[]
}

export function toShoppingRecipe({
  servings,
  ingredients,
}: ShoppingRecipeRow): ShoppingRecipe {
  return {
    servings,
    ingredients: ingredients.map(
      ({
        localId,
        foodKey,
        foodRevision,
        form,
        grams,
        required,
        foodItem,
      }) => ({
        localId,
        foodKey,
        foodRevision,
        name: foodItem.food.aliases[0]?.term ?? foodKey,
        form,
        grams: grams.toNumber(),
        required,
      }),
    ),
  }
}
