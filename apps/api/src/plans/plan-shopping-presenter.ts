import {
  OUTPUT_DECIMALS,
  roundTo,
  type ShoppingAmount,
  type ShoppingItem,
} from '@kitchensaver/nutrition'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import type {
  ShoppingManualItem,
  ShoppingMark,
} from '../generated/prisma/client.js'
import { toIsoDate } from '../common/dates.js'
import type { MealReview } from './plan-meal-detail.js'
import { FOOD_GROUP_DEPARTMENTS } from './constants.js'
import { isWithheld } from './plan-meal-presenter.js'
import type { ShoppingManualItemDto } from './plan-shopping-items.dto.js'
import type {
  ShoppingItemMarkDto,
  ShoppingMarkDto,
} from './plan-shopping-marks.dto.js'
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

export function toShoppingManualItem({
  id,
  name,
  quantity,
  collectedAt,
  revision,
  createdAt,
}: ShoppingManualItem): ShoppingManualItemDto {
  return {
    id,
    name,
    quantity,
    collected: collectedAt !== null,
    revision,
    createdAt: createdAt.toISOString(),
  }
}

export function toShoppingMark({
  foodKey,
  form,
  state,
  requiredG,
  optionalG,
  markedAt,
  revision,
}: ShoppingMark): ShoppingMarkDto {
  return {
    foodKey,
    form,
    state,
    requiredG: requiredG.toNumber(),
    optionalG: optionalG.toNumber(),
    markedAt: markedAt.toISOString(),
    revision,
  }
}

function missingGrams(neededG: number, markedG: number) {
  return Math.max(0, roundTo(neededG - markedG, OUTPUT_DECIMALS.grams))
}

export function toItemMark(
  { requiredG, optionalG, unmeasured }: ShoppingAmount,
  mark: ShoppingMark | undefined,
): ShoppingItemMarkDto | null {
  if (!mark) return null
  const markedRequiredG = mark.requiredG.toNumber()
  const markedOptionalG = mark.optionalG.toNumber()
  const canFallShort = mark.state !== 'EXCLUDED' && !unmeasured
  return {
    state: mark.state,
    requiredG: markedRequiredG,
    optionalG: markedOptionalG,
    markedAt: mark.markedAt.toISOString(),
    revision: mark.revision,
    moreRequiredG: canFallShort ? missingGrams(requiredG, markedRequiredG) : 0,
    moreOptionalG: canFallShort ? missingGrams(optionalG, markedOptionalG) : 0,
  }
}

export function toShoppingListItems(
  items: readonly ShoppingItem[],
  meals: readonly ShoppingListMealDto[],
  facts: ReadonlyMap<string, FoodFacts>,
  marks: ReadonlyMap<string, ShoppingMark>,
  labelFoodKeysByMeal: ReadonlyMap<string, ReadonlySet<string>>,
): ShoppingListItemDto[] {
  const reviewMealIds = new Set(
    meals.filter(({ review }) => review.required).map(({ mealId }) => mealId),
  )
  return items.map((item) => {
    const key = foodImageKey(item.foodKey, item.form)
    const { images = [], department = 'OTHER' } = facts.get(key) ?? {}
    return {
      ...item,
      images,
      department,
      mark: toItemMark(item, marks.get(key)),
      reviewMealIds: item.mealIds.filter((mealId) => reviewMealIds.has(mealId)),
      labelCheckMealIds: item.mealIds.filter(
        (mealId) =>
          reviewMealIds.has(mealId) &&
          labelFoodKeysByMeal.get(mealId)?.has(item.foodKey),
      ),
    }
  })
}
