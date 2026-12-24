import type { MealType } from '@kitchensaver/nutrition'

import { toDbDate } from '../common/dates.js'
import type { Prisma } from '../generated/prisma/client.js'
import type { ChosenMeal } from './plan-menu-selection.js'

export interface PlanMealOwner {
  planId: string
  accountId: string
}

function toSlotKey(mealDate: Date, mealType: MealType) {
  return `${mealDate.toISOString()}|${mealType}`
}

export async function writePlanMeals(
  { planMeal, mealParticipantPortion }: Prisma.TransactionClient,
  { planId, accountId }: PlanMealOwner,
  choices: readonly ChosenMeal[],
) {
  const rows = choices.map(({ mealDate, mealType, candidate }) => ({
    mealDay: toDbDate(mealDate),
    mealType,
    candidate,
  }))
  await planMeal.deleteMany({
    where: {
      planId,
      accountId,
      OR: rows.map(({ mealDay, mealType }) => ({
        mealDate: mealDay,
        mealType,
      })),
    },
  })
  const created = await planMeal.createManyAndReturn({
    data: rows.map(({ mealDay, mealType, candidate: { recipeId } }) => ({
      planId,
      accountId,
      mealDate: mealDay,
      mealType,
      recipeVersionId: recipeId,
    })),
    select: { id: true, mealDate: true, mealType: true },
  })
  const mealIds = new Map(
    created.map(({ id, mealDate, mealType }) => [
      toSlotKey(mealDate, mealType),
      id,
    ]),
  )
  await mealParticipantPortion.createMany({
    data: rows.flatMap(({ mealDay, mealType, candidate: { portions } }) => {
      const planMealId = mealIds.get(toSlotKey(mealDay, mealType))
      if (!planMealId) throw new Error('A written plan meal was not returned')
      return portions.map(
        ({ personId, factor, kcal, targetKcal, deviationRatio, bound }) => ({
          planMealId,
          planId,
          personId,
          factor,
          nutritionTotals: { kcal, targetKcal, deviationRatio, bound },
        }),
      )
    }),
  })
}
