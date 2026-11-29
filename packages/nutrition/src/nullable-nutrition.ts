import { NUTRIENT_KEYS } from './constants.js'
import type { NullableNutrition, NutrientKey } from './types.js'

export function mapNutrients(
  source: NullableNutrition,
  transform: (amount: number | null, key: NutrientKey) => number | null,
): NullableNutrition {
  return {
    kcal: transform(source.kcal, 'kcal'),
    proteinG: transform(source.proteinG, 'proteinG'),
    fatG: transform(source.fatG, 'fatG'),
    carbsG: transform(source.carbsG, 'carbsG'),
  }
}

export function addNutrients(
  first: NullableNutrition,
  second: NullableNutrition,
): NullableNutrition {
  return mapNutrients(first, (amount, key) => {
    const other = second[key]
    return amount === null || other === null ? null : amount + other
  })
}

export function missingNutrients(source: NullableNutrition): NutrientKey[] {
  return NUTRIENT_KEYS.filter((key) => source[key] === null)
}
