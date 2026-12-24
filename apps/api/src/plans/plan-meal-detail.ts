import {
  type CheckedIngredient,
  isAwaitingLabel,
  isVerifiedComposition,
  OUTPUT_DECIMALS,
  roundTo,
  type SharedMealParticipantResult,
} from '@kitchensaver/nutrition'

import type { MealRecipe, PerServingNutrition } from '../catalog/meal-recipe.js'
import type {
  PlanMealCheckDto,
  PlanMealReviewReasonDto,
} from './plan-meal-detail.dto.js'
import type { MealTotals } from './plan-meals.js'
import type { MealWarningCode } from './types.js'

export interface MealReview {
  required: boolean
  reasons: PlanMealReviewReasonDto[]
  warnings: MealWarningCode[]
}

export function scaleGrams(grams: number, scale: number) {
  return roundTo(grams * scale, OUTPUT_DECIMALS.grams)
}

export function scaleAmount(amount: number | null, scale: number) {
  return amount === null
    ? null
    : roundTo(amount * scale, OUTPUT_DECIMALS.amount)
}

function portionValue(value: number | null | undefined, factor: number) {
  return typeof value === 'number'
    ? roundTo(value * factor, OUTPUT_DECIMALS.grams)
    : null
}

function nullableRounded(value: number | null, decimals: number) {
  return value === null ? null : roundTo(value, decimals)
}

export function roundPortionTotals({
  kcal,
  targetKcal,
  deviationRatio,
}: Pick<MealTotals, 'kcal' | 'targetKcal' | 'deviationRatio'>) {
  return {
    kcal: roundTo(kcal, OUTPUT_DECIMALS.kcal),
    targetKcal: roundTo(targetKcal, OUTPUT_DECIMALS.kcal),
    deviationRatio: roundTo(deviationRatio, OUTPUT_DECIMALS.ratio),
  }
}

export function roundPerServing(perServing: PerServingNutrition | null) {
  if (perServing === null) return null
  const { kcal, proteinG, fatG, carbsG } = perServing
  return {
    kcal: nullableRounded(kcal, OUTPUT_DECIMALS.kcal),
    proteinG: nullableRounded(proteinG, OUTPUT_DECIMALS.grams),
    fatG: nullableRounded(fatG, OUTPUT_DECIMALS.grams),
    carbsG: nullableRounded(carbsG, OUTPUT_DECIMALS.grams),
  }
}

export function roundRatio(ratio: number | null) {
  return nullableRounded(ratio, OUTPUT_DECIMALS.ratio)
}

export function portionMacros(
  perServing: PerServingNutrition | null,
  factor: number,
) {
  return {
    proteinG: portionValue(perServing?.proteinG, factor),
    fatG: portionValue(perServing?.fatG, factor),
    carbsG: portionValue(perServing?.carbsG, factor),
  }
}

export function toPersonCheck(
  result: SharedMealParticipantResult | undefined,
): PlanMealCheckDto {
  if (!result) return { status: 'NOT_CHECKED', verdict: null, badge: null }
  return {
    status: 'CHECKED',
    verdict: result.result.verdict,
    badge: result.result.badge,
  }
}

type ReviewRecipe = Pick<MealRecipe, 'status'> & {
  checked: Pick<MealRecipe['checked'], 'ingredients'>
}

interface ReviewInput {
  recipe: ReviewRecipe
  participantIds: readonly string[]
  checks: ReadonlyMap<string, SharedMealParticipantResult>
  extraPortions: number
}

function personReasons(
  participantIds: readonly string[],
  checks: ReadonlyMap<string, SharedMealParticipantResult>,
) {
  return participantIds.flatMap((personId): PlanMealReviewReasonDto[] => {
    const verdict = checks.get(personId)?.result.verdict
    if (verdict === undefined) return [{ code: 'PERSON_NOT_CHECKED', personId }]
    if (verdict === 'BLOCKED') {
      return [{ code: 'BLOCKED_BY_RESTRICTION', personId }]
    }
    if (verdict === 'NEEDS_VERIFICATION') {
      return [{ code: 'NEEDS_VERIFICATION', personId }]
    }
    return []
  })
}

export function findLabelCheckFoodKeys({
  recipe: { checked },
  participantIds,
  checks,
}: Pick<ReviewInput, 'participantIds' | 'checks'> & {
  recipe: Pick<ReviewRecipe, 'checked'>
}) {
  const results = [...checks.values()].map(({ result }) => result)
  if (results.some(({ verdict }) => verdict === 'BLOCKED')) {
    return new Set<string>()
  }
  const waiting = checked.ingredients.filter(isAwaitingLabel)
  const flaggedIds = new Set(
    results
      .filter(({ verdict }) => verdict === 'NEEDS_VERIFICATION')
      .flatMap(({ reasons }) => reasons)
      .flatMap(({ ingredientId }) => (ingredientId ? [ingredientId] : [])),
  )
  const needsLabel = (ingredient: CheckedIngredient) =>
    participantIds.length === 0 || flaggedIds.has(ingredient.id)
  return new Set(
    waiting
      .filter(needsLabel)
      .flatMap(({ foodKey }) => (foodKey ? [foodKey] : [])),
  )
}

function hasUnverifiedIngredient({ checked }: ReviewRecipe) {
  return checked.ingredients.some(
    ({ allergenMetadata }) => !isVerifiedComposition(allergenMetadata),
  )
}

export function reviewMeal({
  recipe,
  participantIds,
  checks,
  extraPortions,
}: ReviewInput): MealReview {
  const warnings: MealWarningCode[] = []
  if (extraPortions > 0) warnings.push('EXTRA_PORTIONS_NOT_CHECKED')
  const reasons: PlanMealReviewReasonDto[] = []
  if (recipe.status !== 'PUBLISHED') {
    reasons.push({ code: 'RECIPE_NOT_PUBLISHED', personId: null })
  }
  if (participantIds.length === 0) {
    warnings.unshift('NO_RESTRICTIONS_CHECKED')
    if (hasUnverifiedIngredient(recipe)) {
      reasons.push({ code: 'NEEDS_VERIFICATION', personId: null })
    }
  }
  reasons.push(...personReasons(participantIds, checks))
  return { required: reasons.length > 0, reasons, warnings }
}
