import { randomUUID } from 'node:crypto'

import { expect } from 'vitest'

import {
  createPlan as createDinnerPlan,
  createReadyPerson,
  setup,
} from './plan-api.js'
import {
  type IngredientSpec,
  type PlanningRecipeSpec,
  publishPlanningRecipe,
} from './planning-recipes.js'

export const [FIRST_DAY, SECOND_DAY] = ['2026-12-07', '2026-12-08'] as const

export function slot(mealDate: string) {
  return { mealDate, mealType: 'SNACK' } as const
}

export function ingredient(
  name: string,
  grams: number,
  rest: Partial<IngredientSpec> = {},
): IngredientSpec {
  return { name: `${name} ${randomUUID()}`, grams, ...rest }
}

export async function shoppingWorld(extraPlan: object = {}) {
  const context = await setup()
  const { prisma, peopleApi, plansApi } = context
  const dish = (changes: Partial<PlanningRecipeSpec> = {}) =>
    publishPlanningRecipe(prisma, {
      mealType: 'SNACK',
      kcalPerServing: 200,
      totalMinutes: 1,
      ingredients: [ingredient('rice', 200), ingredient('chicken', 100)],
      ...changes,
    })
  const personId = await createReadyPerson(peopleApi)
  const plan = await createDinnerPlan(plansApi, [personId], {
    mealTypes: ['SNACK'],
    ...extraPlan,
  })
  return { ...context, dish, personId, plan }
}

export type ShoppingWorld = Awaited<ReturnType<typeof shoppingWorld>>

export async function chooseDish(
  { plansApi }: ShoppingWorld,
  planId: string,
  revision: number,
  mealDate: string,
  candidateId: string,
) {
  const response = await plansApi.selectCandidate(planId, {
    revision,
    ...slot(mealDate),
    candidateId,
  })
  expect(response.status).toBe(200)
  return response.body as {
    revision: number
    meals: { id: string; mealDate: string; recipe: { title: string } }[]
  }
}
