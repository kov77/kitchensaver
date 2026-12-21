import type { ShoppingItem } from '@kitchensaver/nutrition'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import { toIsoDate } from '../common/dates.js'
import type { MealReview } from './plan-meal-detail.js'
import { isWithheld } from './plan-meal-presenter.js'
import type {
  ShoppingListItemDto,
  ShoppingListMealDto,
} from './plan-shopping.dto.js'
import type { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'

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

export function foodImageKey(foodKey: string, form: string) {
  return `${foodKey}|${form}`
}

export function newestFoodImages(
  ingredients: readonly {
    foodKey: string
    foodRevision: number
    form: string
    images: CatalogImageDto[]
  }[],
) {
  const newest = new Map<
    string,
    { revision: number; images: CatalogImageDto[] }
  >()
  for (const { foodKey, foodRevision, form, images } of ingredients) {
    const key = foodImageKey(foodKey, form)
    const known = newest.get(key)
    if (!known || known.revision < foodRevision) {
      newest.set(key, { revision: foodRevision, images })
    }
  }
  return new Map([...newest].map(([key, { images }]) => [key, images]))
}

export function toShoppingListItems(
  items: readonly ShoppingItem[],
  meals: readonly ShoppingListMealDto[],
  images: ReadonlyMap<string, CatalogImageDto[]>,
): ShoppingListItemDto[] {
  const reviewMealIds = new Set(
    meals.filter(({ review }) => review.required).map(({ mealId }) => mealId),
  )
  return items.map((item) => ({
    ...item,
    images: images.get(foodImageKey(item.foodKey, item.form)) ?? [],
    reviewMealIds: item.mealIds.filter((mealId) => reviewMealIds.has(mealId)),
  }))
}
