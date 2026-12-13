import type { ShoppingItem } from '@kitchensaver/nutrition'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import { toIsoDate } from '../common/dates.js'
import type { MealReview } from './plan-meal-detail.js'
import { isWithheld } from './plan-meal-presenter.js'
import type {
  ShoppingListItemDto,
  ShoppingListMealDto,
} from './plan-shopping.dto.js'

interface ShoppingMealSource {
  id: string
  mealDate: Date
  mealType: string
}

export function toShoppingListMeal(
  { id, mealDate, mealType }: ShoppingMealSource,
  recipe: MealRecipe,
  review: MealReview,
  checkedAt: Date | null,
): ShoppingListMealDto {
  return {
    mealId: id,
    mealDate: toIsoDate(mealDate),
    mealType,
    instructionsWithheld: isWithheld(recipe),
    review: { ...review, checkedAt: checkedAt?.toISOString() ?? null },
  }
}

export function toShoppingListItems(
  items: readonly ShoppingItem[],
  meals: readonly ShoppingListMealDto[],
): ShoppingListItemDto[] {
  const reviewMealIds = new Set(
    meals.filter(({ review }) => review.required).map(({ mealId }) => mealId),
  )
  return items.map((item) => ({
    ...item,
    reviewMealIds: item.mealIds.filter((mealId) => reviewMealIds.has(mealId)),
  }))
}
