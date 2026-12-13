import type { MealType, MenuCandidate } from '@kitchensaver/nutrition'

import { toDbDate } from '../common/dates.js'
import type { Prisma } from '../generated/prisma/client.js'

export interface PlanMealTarget {
  planId: string
  accountId: string
  mealDate: string
  mealType: MealType
}

export async function writePlanMeal(
  { planMeal, mealParticipantPortion }: Prisma.TransactionClient,
  { planId, accountId, mealDate, mealType }: PlanMealTarget,
  { recipeId, portions }: MenuCandidate,
) {
  const mealDay = toDbDate(mealDate)
  await planMeal.deleteMany({
    where: { planId, accountId, mealDate: mealDay, mealType },
  })
  const { id: planMealId } = await planMeal.create({
    data: {
      planId,
      accountId,
      mealDate: mealDay,
      mealType,
      recipeVersionId: recipeId,
    },
    select: { id: true },
  })
  await mealParticipantPortion.createMany({
    data: portions.map(
      ({ personId, factor, kcal, targetKcal, deviationRatio, bound }) => ({
        planMealId,
        planId,
        personId,
        factor,
        nutritionTotals: { kcal, targetKcal, deviationRatio, bound },
      }),
    ),
  })
}
