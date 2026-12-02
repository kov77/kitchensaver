import {
  DEFAULT_MEAL_SHARES,
  MEAL_SHARE_SUM_TOLERANCE,
  MEAL_TYPES,
  PORTION_LIMITS,
} from './constants.js'
import { NutritionInputError } from './errors.js'
import type { MealShares, PortionRequest, PortionResult } from './types.js'

export function validateMealShares(shares: MealShares) {
  const values = MEAL_TYPES.map((mealType) => shares[mealType])
  const sum = values.reduce((total, share) => total + share, 0)
  const valid =
    values.every((share) => Number.isFinite(share) && share > 0) &&
    Math.abs(sum - 1) <= MEAL_SHARE_SUM_TOLERANCE
  if (!valid) throw new NutritionInputError('MEAL_SHARES_INVALID')
}

function assertFiniteNonNegative(value: number | null) {
  if (value !== null && (!Number.isFinite(value) || value < 0)) {
    throw new NutritionInputError('PORTION_INPUT_INVALID')
  }
}

const ROUNDING_TOLERANCE = 1e-9

export function planPersonPortion({
  dailyKcal,
  mealType,
  recipeKcalPerServing,
  mealShares = DEFAULT_MEAL_SHARES,
}: PortionRequest): PortionResult {
  validateMealShares(mealShares)
  if (!MEAL_TYPES.some((known) => known === mealType)) {
    throw new NutritionInputError('PORTION_INPUT_INVALID')
  }
  assertFiniteNonNegative(dailyKcal)
  assertFiniteNonNegative(recipeKcalPerServing)
  if (dailyKcal === null || dailyKcal === 0) {
    return { status: 'UNAVAILABLE', reason: 'GOAL_MISSING' }
  }
  if (recipeKcalPerServing === null || recipeKcalPerServing === 0) {
    return { status: 'UNAVAILABLE', reason: 'RECIPE_KCAL_UNKNOWN' }
  }

  const targetKcal = dailyKcal * mealShares[mealType]
  const wanted = targetKcal / recipeKcalPerServing
  const { minFactor, maxFactor, step } = PORTION_LIMITS
  const settled = Math.round(wanted / ROUNDING_TOLERANCE) * ROUNDING_TOLERANCE
  const stepped = Math.round(settled / step) * step
  const factor = Math.min(maxFactor, Math.max(minFactor, stepped))
  const kcal = factor * recipeKcalPerServing
  const deviationRatio = (kcal - targetKcal) / targetKcal
  if (![targetKcal, kcal, deviationRatio].every(Number.isFinite)) {
    throw new NutritionInputError('PORTION_INPUT_INVALID')
  }
  const bound = wanted < minFactor ? 'MIN' : wanted > maxFactor ? 'MAX' : null
  return {
    status: 'ESTIMATED',
    factor,
    kcal,
    targetKcal,
    deviationRatio,
    bound,
  }
}
