import type { PlanMealDetail } from '@/api/types'

export function toNutritionLine(
  perServing: PlanMealDetail['nutrition']['perServing'],
) {
  if (!perServing) return null
  const { kcal, proteinG, fatG, carbsG } = perServing
  if (kcal === null || proteinG === null || fatG === null || carbsG === null) {
    return null
  }
  return { kcal, protein: proteinG, fat: fatG, carbs: carbsG }
}
