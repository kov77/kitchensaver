import { NutritionInputError } from './errors.js'
import { calculateIngredientNutrition, finishedGrams } from './food.js'
import { macroEnergyKcal } from './goals.js'
import {
  addNutrients,
  mapNutrients,
  missingNutrients,
} from './nullable-nutrition.js'
import type {
  IngredientPortion,
  NullableNutrition,
  NutrientKey,
} from './types.js'

export interface RecipeNutrition {
  totals: NullableNutrition
  ingredients: NullableNutrition[]
  missing: NutrientKey[]
  finishedMassG: number
  per100gFinished: NullableNutrition | null
  energyCheck: {
    statedKcal: number | null
    macroKcal: number | null
    differenceRatio: number | null
  }
}

const ZERO_NUTRITION: NullableNutrition = {
  kcal: 0,
  proteinG: 0,
  fatG: 0,
  carbsG: 0,
}

function energyDifferenceRatio(
  statedKcal: number | null,
  macroKcal: number | null,
) {
  if (statedKcal === null || macroKcal === null) return null
  const larger = Math.max(statedKcal, macroKcal)
  return larger > 0 ? Math.abs(macroKcal - statedKcal) / larger : null
}

function macroEnergyOf({ proteinG, fatG, carbsG }: NullableNutrition) {
  if (proteinG === null || fatG === null || carbsG === null) return null
  return macroEnergyKcal({ proteinG, fatG, carbsG })
}

export function calculateRecipeNutrition(
  portions: readonly IngredientPortion[],
): RecipeNutrition {
  if (portions.length === 0) throw new NutritionInputError('RECIPE_EMPTY')

  const ingredients = portions.map(calculateIngredientNutrition)
  const totals = ingredients.reduce(addNutrients, ZERO_NUTRITION)
  const finishedMassG = portions.reduce(
    (sum, portion) => sum + finishedGrams(portion),
    0,
  )
  const macroKcal = macroEnergyOf(totals)
  return {
    totals,
    ingredients,
    missing: missingNutrients(totals),
    finishedMassG,
    per100gFinished:
      finishedMassG > 0
        ? mapNutrients(totals, (amount) =>
            amount === null ? null : (amount * 100) / finishedMassG,
          )
        : null,
    energyCheck: {
      statedKcal: totals.kcal,
      macroKcal,
      differenceRatio: energyDifferenceRatio(totals.kcal, macroKcal),
    },
  }
}
