import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import {
  createPlan as createDinnerPlan,
  createReadyPerson,
  setup,
} from '../support/plan-api.js'
import {
  type IngredientSpec,
  type PlanningRecipeSpec,
  publishPlanningRecipe,
} from '../support/planning-recipes.js'

const [FIRST_DAY, SECOND_DAY] = ['2026-12-07', '2026-12-08'] as const

function slot(mealDate: string) {
  return { mealDate, mealType: 'SNACK' } as const
}

function ingredient(
  name: string,
  grams: number,
  rest: Partial<IngredientSpec> = {},
): IngredientSpec {
  return { name: `${name} ${randomUUID()}`, grams, ...rest }
}

async function world(extraPlan: object = {}) {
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

type World = Awaited<ReturnType<typeof world>>

async function chooseDish(
  { plansApi }: World,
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
    meals: { id: string; mealDate: string }[]
  }
}

function amounts(body: {
  items: { name: string; requiredG: number }[]
}): Record<string, number> {
  return Object.fromEntries(
    body.items.map(({ name, requiredG }) => [name, requiredG]),
  )
}

describe('GET /plans/:id/shopping-list', () => {
  test('lists every food of the stored meals scaled to the servings', async () => {
    const context = await world()
    const rice = ingredient('rice', 200)
    const chicken = ingredient('chicken', 100)
    const recipe = await context.dish({ ingredients: [rice, chicken] })
    const { meals } = await chooseDish(
      context,
      context.plan.id,
      1,
      FIRST_DAY,
      recipe.id,
    )

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(2)
    expect(response.body.items).toEqual([
      {
        foodKey: expect.any(String),
        form: 'RAW',
        name: chicken.name,
        requiredG: 50,
        optionalG: 0,
        unmeasured: false,
        mealIds: [meals[0]?.id],
      },
      {
        foodKey: expect.any(String),
        form: 'RAW',
        name: rice.name,
        requiredG: 100,
        optionalG: 0,
        unmeasured: false,
        mealIds: [meals[0]?.id],
      },
    ])
  })

  test('adds a food that two meals share and names both meals', async () => {
    const context = await world()
    const rice = ingredient('rice', 200)
    const recipe = await context.dish({ ingredients: [rice] })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)
    const { meals } = await chooseDish(
      context,
      context.plan.id,
      2,
      SECOND_DAY,
      recipe.id,
    )

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.body.items).toEqual([
      expect.objectContaining({
        name: rice.name,
        requiredG: 200,
        mealIds: meals.map(({ id }) => id).sort(),
      }),
    ])
  })

  test('counts the extra portions once for each cooking', async () => {
    const context = await world({ extraPortions: 2 })
    const rice = ingredient('rice', 200)
    const recipe = await context.dish({ ingredients: [rice] })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(amounts(response.body)).toEqual({ [rice.name]: 300 })
  })

  test('sums the portions of every participant', async () => {
    const context = await world()
    const rice = ingredient('rice', 200)
    const recipe = await context.dish({ ingredients: [rice] })
    const secondId = await createReadyPerson(
      context.peopleApi,
      undefined,
      'Ben',
    )
    const plan = await createDinnerPlan(
      context.plansApi,
      [context.personId, secondId],
      {
        mealTypes: ['SNACK'],
        kcalOverrides: [{ personId: secondId, dailyKcal: 3000 }],
      },
    )
    const { meals } = await chooseDish(
      context,
      plan.id,
      1,
      FIRST_DAY,
      recipe.id,
    )

    const response = await context.plansApi.shoppingList(plan.id)

    expect(meals).toHaveLength(1)
    expect(amounts(response.body)).toEqual({ [rice.name]: 250 })
  })

  test('keeps optional lines apart and marks a line without an amount', async () => {
    const context = await world()
    const rice = ingredient('rice', 200)
    const parsley = ingredient('parsley', 40, { required: false })
    const salt = ingredient('salt', 0)
    const recipe = await context.dish({ ingredients: [rice, parsley, salt] })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)

    const response = await context.plansApi.shoppingList(context.plan.id)

    const byName = new Map(
      response.body.items.map((item: { name: string }) => [item.name, item]),
    )
    expect(byName.get(rice.name)).toMatchObject({
      requiredG: 100,
      optionalG: 0,
      unmeasured: false,
    })
    expect(byName.get(parsley.name)).toMatchObject({
      requiredG: 0,
      optionalG: 20,
      unmeasured: false,
    })
    expect(byName.get(salt.name)).toMatchObject({
      requiredG: 0,
      optionalG: 0,
      unmeasured: true,
    })
  })

  test('follows the plan when the dish of a slot is replaced', async () => {
    const context = await world()
    const oldRice = ingredient('rice', 200)
    const newBeans = ingredient('beans', 300)
    const old = await context.dish({ ingredients: [oldRice] })
    const replacement = await context.dish({ ingredients: [newBeans] })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, old.id)
    await chooseDish(context, context.plan.id, 2, FIRST_DAY, replacement.id)

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.body.revision).toBe(3)
    expect(amounts(response.body)).toEqual({ [newBeans.name]: 150 })
  })

  test('returns an empty list for a plan without meals', async () => {
    const { plansApi, plan } = await world()

    const response = await plansApi.shoppingList(plan.id)

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ revision: 1, items: [] })
  })

  test('keeps listing the recipe version of a meal after it was retired', async () => {
    const context = await world()
    const rice = ingredient('rice', 200)
    const recipe = await context.dish({ ingredients: [rice] })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)
    await context.prisma.recipeVersion.update({
      where: { id: recipe.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SUPERSEDED',
      },
    })

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(amounts(response.body)).toEqual({ [rice.name]: 100 })
  })

  test('works for an archived plan', async () => {
    const context = await world()
    const rice = ingredient('rice', 200)
    const recipe = await context.dish({ ingredients: [rice] })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)
    await context.plansApi.archive(context.plan.id)

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.status).toBe(200)
    expect(amounts(response.body)).toEqual({ [rice.name]: 100 })
  })

  test('leaves out a meal that nobody eats any more in an archived plan', async () => {
    const context = await world()
    const recipe = await context.dish()
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)
    await context.plansApi.archive(context.plan.id)
    await context.peopleApi.remove(context.personId)

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.status).toBe(200)
    expect(response.body.items).toEqual([])
  })

  test('does not change the plan', async () => {
    const context = await world()
    const recipe = await context.dish()
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)

    await context.plansApi.shoppingList(context.plan.id)

    const stored = await context.plansApi.get(context.plan.id)
    expect(stored.body).toMatchObject({ revision: 2 })
    expect(stored.body.meals).toHaveLength(1)
  })

  test('answers 404 for the plan of another account and 401 without a token', async () => {
    const context = await world()
    const recipe = await context.dish()
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)

    const other = await context.otherPlansApi.shoppingList(context.plan.id)
    const anonymous = await request(context.server).get(
      `/api/v1/plans/${context.plan.id}/shopping-list`,
    )
    const unknown = await context.plansApi.shoppingList(randomUUID())
    const notUuid = await context.plansApi.shoppingList('not-a-uuid')

    expect([
      other.status,
      anonymous.status,
      unknown.status,
      notUuid.status,
    ]).toEqual([404, 401, 404, 404])
    expect(other.body.code).toBe('PLAN_NOT_FOUND')
  })
})
