import type { QueryKey } from '@tanstack/react-query'

import {
  PERSON_QUERY_KEY,
  PLAN_MEAL_KEY_PART,
  PLANS_LIST_QUERY_KEY,
  PLANS_QUERY_KEY,
  PRODUCT_CONFIRMATIONS_QUERY_KEY,
  RECIPE_MARKS_QUERY_KEY,
  RECIPE_PREVIEWS_QUERY_KEY,
} from './constants'
import type {
  MealType,
  PlanListFilter,
  PreviewReplacementsBody,
  RecipeMarkValue,
} from './types'

export function getPersonKey(personId: string) {
  return [...PERSON_QUERY_KEY, personId] as const
}

export function getPersonRemovalKey(personId: string) {
  return [...getPersonKey(personId), 'removal-preview'] as const
}

export function getAllergiesKey(personId: string) {
  return [...getPersonKey(personId), 'allergies'] as const
}

export function getExclusionsKey(personId: string) {
  return [...getPersonKey(personId), 'exclusions'] as const
}

export function getPreferencesKey(personId: string) {
  return [...getPersonKey(personId), 'preferences'] as const
}

export function getBodyParametersKey(personId: string) {
  return [...getPersonKey(personId), 'body-parameters'] as const
}

export function getPlansListKey(status: PlanListFilter) {
  return [...PLANS_LIST_QUERY_KEY, status] as const
}

export function getPlanKey(planId: string) {
  return [...PLANS_QUERY_KEY, planId] as const
}

export function getPlanShoppingListKey(planId: string) {
  return [...getPlanKey(planId), 'shopping-list'] as const
}

export function getPlanMenusKey(planId: string) {
  return [...getPlanKey(planId), 'menus'] as const
}

export function getPlanCandidatesKey(
  planId: string,
  mealDate: string,
  mealType: MealType,
  excludedCandidateIds: readonly string[],
) {
  return [
    ...getPlanKey(planId),
    'candidates',
    mealDate,
    mealType,
    excludedCandidateIds,
  ] as const
}

export function getPlanReplacementsKey(
  planId: string,
  body: PreviewReplacementsBody,
) {
  return [...getPlanKey(planId), 'replacements', body] as const
}

export function getPlanMealKey(planId: string, mealId: string) {
  return [...getPlanKey(planId), PLAN_MEAL_KEY_PART, mealId] as const
}

export function isPlanMealKey(queryKey: QueryKey) {
  const [root, , part] = queryKey
  return root === PLANS_QUERY_KEY[0] && part === PLAN_MEAL_KEY_PART
}

export function getFavoriteIdsKey() {
  return [...RECIPE_MARKS_QUERY_KEY, 'favorite-ids'] as const
}

export function getDislikedIdsKey() {
  return [...RECIPE_MARKS_QUERY_KEY, 'disliked-ids'] as const
}

export function getRecipeMarksKey(mark: RecipeMarkValue) {
  return [...RECIPE_MARKS_QUERY_KEY, mark] as const
}

export function getConfirmableFoodsKey() {
  return [...PRODUCT_CONFIRMATIONS_QUERY_KEY, 'foods'] as const
}

export function getRecipePreviewKey(recipeVersionId: string) {
  return [...RECIPE_PREVIEWS_QUERY_KEY, recipeVersionId] as const
}
