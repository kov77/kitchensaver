import type { ShoppingItem } from '@kitchensaver/nutrition'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import { toIsoDate } from '../common/dates.js'
import type { MealReview } from './plan-meal-detail.js'
import { FOOD_GROUP_DEPARTMENTS } from './constants.js'
import { isWithheld } from './plan-meal-presenter.js'
import type {
  ShoppingListItemDto,
  ShoppingListMealDto,
} from './plan-shopping.dto.js'
import type { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'
import type { ShoppingDepartment } from './types.js'

interface FoodFacts {
  images: CatalogImageDto[]
  department: ShoppingDepartment
}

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
    title: recipe.title,
    instructionsWithheld: isWithheld(recipe),
    review: { ...review, checkedAt: checkedAt?.toISOString() ?? null },
  }
}

export function foodImageKey(foodKey: string, form: string) {
  return `${foodKey}|${form}`
}

export function toDepartment(foodGroup: string): ShoppingDepartment {
  return FOOD_GROUP_DEPARTMENTS.get(foodGroup) ?? 'OTHER'
}

export function newestFoodFacts(
  ingredients: readonly {
    foodKey: string
    foodRevision: number
    form: string
    foodGroup: string
    images: CatalogImageDto[]
  }[],
) {
  const newest = new Map<string, { revision: number; facts: FoodFacts }>()
  for (const {
    foodKey,
    foodRevision,
    form,
    foodGroup,
    images,
  } of ingredients) {
    const key = foodImageKey(foodKey, form)
    const known = newest.get(key)
    if (!known || known.revision < foodRevision) {
      newest.set(key, {
        revision: foodRevision,
        facts: { images, department: toDepartment(foodGroup) },
      })
    }
  }
  return new Map([...newest].map(([key, { facts }]) => [key, facts]))
}

export function toShoppingListItems(
  items: readonly ShoppingItem[],
  meals: readonly ShoppingListMealDto[],
  facts: ReadonlyMap<string, FoodFacts>,
): ShoppingListItemDto[] {
  const reviewMealIds = new Set(
    meals.filter(({ review }) => review.required).map(({ mealId }) => mealId),
  )
  return items.map((item) => {
    const { images = [], department = 'OTHER' } =
      facts.get(foodImageKey(item.foodKey, item.form)) ?? {}
    return {
      ...item,
      images,
      department,
      reviewMealIds: item.mealIds.filter((mealId) => reviewMealIds.has(mealId)),
    }
  })
}
