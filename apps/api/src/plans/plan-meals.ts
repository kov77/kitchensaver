import * as zod from 'zod'

export const mealTotalsSchema = zod.strictObject({
  kcal: zod.number(),
  targetKcal: zod.number(),
  deviationRatio: zod.number(),
  bound: zod.enum(['MIN', 'MAX']).nullable(),
})

export type MealTotals = zod.infer<typeof mealTotalsSchema>
