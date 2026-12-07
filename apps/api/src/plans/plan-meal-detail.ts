import {
  isVerifiedComposition,
  type SharedMealParticipantResult,
} from '@kitchensaver/nutrition'

import type { MealRecipe, PerServingNutrition } from '../catalog/meal-recipe.js'
import type { PlanStatus } from '../generated/prisma/client.js'
import type {
  PlanMealCheckDto,
  PlanMealReviewReasonDto,
} from './plan-meal-detail.dto.js'
import type { MealWarningCode } from './types.js'

const GRAMS_ROUNDING_FACTOR = 10

const AMOUNT_ROUNDING_FACTOR = 1000

export interface MealReview {
  required: boolean
  reasons: PlanMealReviewReasonDto[]
  warnings: MealWarningCode[]
}

export function scaleGrams(grams: number, scale: number) {
  return (
    Math.round(grams * scale * GRAMS_ROUNDING_FACTOR) / GRAMS_ROUNDING_FACTOR
  )
}

export function scaleAmount(amount: number | null, scale: number) {
  return amount === null
    ? null
    : Math.round(amount * scale * AMOUNT_ROUNDING_FACTOR) /
        AMOUNT_ROUNDING_FACTOR
}

function portionValue(value: number | null | undefined, factor: number) {
  return typeof value === 'number'
    ? Math.round(value * factor * GRAMS_ROUNDING_FACTOR) / GRAMS_ROUNDING_FACTOR
    : null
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
  planStatus: PlanStatus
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

function hasUnverifiedIngredient({ checked }: ReviewRecipe) {
  return checked.ingredients.some(
    ({ allergenMetadata }) => !isVerifiedComposition(allergenMetadata),
  )
}

export function reviewMeal({
  planStatus,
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
  if (planStatus === 'ARCHIVED') {
    reasons.push({ code: 'PLAN_ARCHIVED', personId: null })
    return { required: true, reasons, warnings }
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
