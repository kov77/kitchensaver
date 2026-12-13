import type { MealType, MenuSlot } from '@kitchensaver/nutrition'

import type { MealPlan } from '../generated/prisma/client.js'
import { storedPlanConfigSchema } from './plan-config.js'
import { slotOutsidePlan } from './plans.errors.js'
import { toDbDate, toIsoDate } from '../common/dates.js'

const MILLISECONDS_PER_DAY = 86_400_000

export function assertSlotInPlan(
  { periodStartDate, periodDays, config }: MealPlan,
  mealDate: string,
  mealType: MealType,
) {
  const dayIndex =
    (toDbDate(mealDate).getTime() - periodStartDate.getTime()) /
    MILLISECONDS_PER_DAY
  const isDayInPlan =
    Number.isInteger(dayIndex) && dayIndex >= 0 && dayIndex < periodDays
  const { mealTypes } = storedPlanConfigSchema.parse(config)
  if (!isDayInPlan || !mealTypes.includes(mealType)) throw slotOutsidePlan()
}

export function listPlanSlots({
  periodStartDate,
  periodDays,
  config,
}: MealPlan): MenuSlot[] {
  const { mealTypes } = storedPlanConfigSchema.parse(config)
  return Array.from({ length: periodDays }, (_unused, dayIndex) =>
    toIsoDate(
      new Date(periodStartDate.getTime() + dayIndex * MILLISECONDS_PER_DAY),
    ),
  ).flatMap((date) => mealTypes.map((mealType) => ({ date, mealType })))
}
