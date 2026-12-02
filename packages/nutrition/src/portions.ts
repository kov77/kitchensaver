import {
  DEFAULT_MEAL_SHARES,
  MEAL_SHARE_SUM_TOLERANCE,
  MEAL_TYPES,
  PORTION_LIMITS,
} from './constants.js'
import { NutritionInputError } from './errors.js'
import type { MealShares, MealType } from './types.js'

export interface PortionRequest {
  dailyKcal: number | null
  mealType: MealType
  recipeKcalPerServing: number | null
  mealShares?: MealShares
}

export type PortionBound = 'MIN' | 'MAX'

export type PortionUnavailableReason = 'GOAL_MISSING' | 'RECIPE_KCAL_UNKNOWN'

export type PortionResult =
  | {
      status: 'ESTIMATED'
      factor: number
      kcal: number
      targetKcal: number
      deviationRatio: number
      bound: PortionBound | null
    }
  | { status: 'UNAVAILABLE'; reason: PortionUnavailableReason }

export function validateMealShares(shares: MealShares) {
  const values = MEAL_TYPES.map((mealType) => shares[mealType])
  const sum = values.reduce((total, share) => total + share, 0)
  const valid =
    values.every((share) => Number.isFinite(share) && share > 0) &&
    Math.abs(sum - 1) <= MEAL_SHARE_SUM_TOLERANCE
  if (!valid) throw new NutritionInputError('MEAL_SHARES_INVALID')
}

function assertPositiveFinite(value: number) {
  if (!Number.isFinite(value) || value < 0) {
    throw new NutritionInputError('PORTION_INPUT_INVALID')
  }
}

export function planPersonPortion({
  dailyKcal,
  mealType,
  recipeKcalPerServing,
  mealShares = DEFAULT_MEAL_SHARES,
}: PortionRequest): PortionResult {
  validateMealShares(mealShares)
  if (dailyKcal === null || dailyKcal === 0) {
    return { status: 'UNAVAILABLE', reason: 'GOAL_MISSING' }
  }
  if (recipeKcalPerServing === null || recipeKcalPerServing === 0) {
    return { status: 'UNAVAILABLE', reason: 'RECIPE_KCAL_UNKNOWN' }
  }
  assertPositiveFinite(dailyKcal)
  assertPositiveFinite(recipeKcalPerServing)

  const targetKcal = dailyKcal * mealShares[mealType]
  const wanted = targetKcal / recipeKcalPerServing
  const { minFactor, maxFactor, step } = PORTION_LIMITS
  const stepped = Math.round(wanted / step) * step
  const factor = Math.min(maxFactor, Math.max(minFactor, stepped))
  const kcal = factor * recipeKcalPerServing
  const bound = wanted < minFactor ? 'MIN' : wanted > maxFactor ? 'MAX' : null
  return {
    status: 'ESTIMATED',
    factor,
    kcal,
    targetKcal,
    deviationRatio: (kcal - targetKcal) / targetKcal,
    bound,
  }
}
