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
import { storeCatalogImage } from '../support/catalog.js'

const PEANUT_ALLERGY = { allergenCode: 'PEANUT' } as const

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
    meals: { id: string; mealDate: string; recipe: { title: string } }[]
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
    expect(response.body.meals).toEqual([
      {
        mealId: meals[0]?.id,
        mealDate: FIRST_DAY,
        mealType: 'SNACK',
        title: meals[0]?.recipe.title,
        instructionsWithheld: false,
        review: {
          required: false,
          reasons: [],
          warnings: [],
          checkedAt: expect.any(String),
        },
      },
    ])
    expect(response.body.items).toEqual([
      {
        foodKey: expect.any(String),
        form: 'RAW',
        name: chicken.name,
        department: 'PRODUCE',
        requiredG: 50,
        optionalG: 0,
        unmeasured: false,
        mealIds: [meals[0]?.id],
        reviewMealIds: [],
        images: [],
        contributions: [
          {
            mealId: meals[0]?.id,
            requiredG: 50,
            optionalG: 0,
            unmeasured: false,
          },
        ],
      },
      {
        foodKey: expect.any(String),
        form: 'RAW',
        name: rice.name,
        department: 'PRODUCE',
        requiredG: 100,
        optionalG: 0,
        unmeasured: false,
        mealIds: [meals[0]?.id],
        reviewMealIds: [],
        images: [],
        contributions: [
          {
            mealId: meals[0]?.id,
            requiredG: 100,
            optionalG: 0,
            unmeasured: false,
          },
        ],
      },
    ])
  })

  test('shows the picture of the food revision the meals use', async () => {
    const context = await world()
    const recipe = await context.dish({
      ingredients: [ingredient('rice', 200)],
    })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)
    const { foodKey, foodRevision } =
      await context.prisma.recipeIngredient.findFirstOrThrow({
        where: { recipeVersionId: recipe.id },
      })
    const image = await storeCatalogImage(context.prisma, {
      foodKey,
      foodRevision,
    })

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.body.items[0].images).toEqual([image])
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
        contributions: meals
          .map(({ id }) => id)
          .sort()
          .map((mealId) => expect.objectContaining({ mealId, requiredG: 100 })),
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
    expect(response.body.meals[0].review).toMatchObject({
      required: false,
      warnings: ['EXTRA_PORTIONS_NOT_CHECKED'],
    })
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
    expect(response.body).toEqual({ revision: 1, meals: [], items: [] })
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
    expect(response.body.meals[0].review).toEqual({
      required: true,
      reasons: [{ code: 'PLAN_ARCHIVED', personId: null }],
      warnings: [],
      checkedAt: null,
    })
    expect(response.body.items[0].reviewMealIds).toEqual(
      response.body.items[0].mealIds,
    )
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

  test('asks for a review of the meal when an allergy was added after the plan was saved', async () => {
    const context = await world()
    const noodles = ingredient('noodles', 100)
    const sauce = ingredient('sauce', 50, { allergens: ['PEANUT'] })
    const recipe = await context.dish({ ingredients: [noodles, sauce] })
    const { meals } = await chooseDish(
      context,
      context.plan.id,
      1,
      FIRST_DAY,
      recipe.id,
    )
    const mealId = meals[0]?.id
    await context.peopleApi
      .restrictions('allergies')
      .add(context.personId, PEANUT_ALLERGY)

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.status).toBe(200)
    expect(response.body.meals[0].review).toMatchObject({
      required: true,
      reasons: [{ code: 'BLOCKED_BY_RESTRICTION', personId: context.personId }],
      checkedAt: expect.any(String),
    })
    expect(amounts(response.body)).toEqual({
      [noodles.name]: 50,
      [sauce.name]: 25,
    })
    for (const item of response.body.items) {
      expect(item.reviewMealIds).toEqual([mealId])
    }
  })

  test('asks for a review when an unverified ingredient meets an allergy added later', async () => {
    const context = await world()
    const pesto = ingredient('pesto', 50, { possibleAllergens: ['MILK'] })
    const recipe = await context.dish({
      ingredients: [ingredient('noodles', 100), pesto],
    })
    const freeId = await createReadyPerson(
      context.peopleApi,
      undefined,
      'Free',
      undefined,
      [],
    )
    const plan = await createDinnerPlan(context.plansApi, [freeId], {
      mealTypes: ['SNACK'],
    })
    await chooseDish(context, plan.id, 1, FIRST_DAY, recipe.id)
    await context.peopleApi
      .restrictions('allergies')
      .add(freeId, PEANUT_ALLERGY)

    const response = await context.plansApi.shoppingList(plan.id)

    expect(response.body.meals[0].review.reasons).toEqual([
      { code: 'NEEDS_VERIFICATION', personId: freeId },
    ])
    expect(amounts(response.body)[pesto.name]).toBe(25)
  })

  test.each([
    ['SAFETY_DEFECT', true],
    ['SUPERSEDED', false],
  ] as const)(
    'asks for a review of a recipe retired for %s and keeps its lines',
    async (retiredReason, instructionsWithheld) => {
      const context = await world()
      const rice = ingredient('rice', 200)
      const recipe = await context.dish({ ingredients: [rice] })
      const { meals } = await chooseDish(
        context,
        context.plan.id,
        1,
        FIRST_DAY,
        recipe.id,
      )
      await context.prisma.recipeVersion.update({
        where: { id: recipe.id },
        data: { status: 'RETIRED', retiredAt: new Date(), retiredReason },
      })

      const response = await context.plansApi.shoppingList(context.plan.id)

      expect(response.body.meals).toEqual([
        expect.objectContaining({
          mealId: meals[0]?.id,
          instructionsWithheld,
          review: expect.objectContaining({
            required: true,
            reasons: [{ code: 'RECIPE_NOT_PUBLISHED', personId: null }],
          }),
        }),
      ])
      expect(amounts(response.body)).toEqual({ [rice.name]: 100 })
      expect(response.body.items[0].reviewMealIds).toEqual([meals[0]?.id])
    },
  )

  test('lists the review of each meal apart from the others', async () => {
    const context = await world()
    const rice = ingredient('rice', 200)
    const sauce = ingredient('sauce', 50, { allergens: ['PEANUT'] })
    const safe = await context.dish({ ingredients: [rice] })
    const peanut = await context.dish({ ingredients: [rice, sauce] })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, safe.id)
    const { meals } = await chooseDish(
      context,
      context.plan.id,
      2,
      SECOND_DAY,
      peanut.id,
    )
    await context.peopleApi
      .restrictions('allergies')
      .add(context.personId, PEANUT_ALLERGY)

    const response = await context.plansApi.shoppingList(context.plan.id)

    const required = response.body.meals.map(
      ({ review }: { review: { required: boolean } }) => review.required,
    )
    const [secondMeal] = meals.filter(({ mealDate }) => mealDate === SECOND_DAY)
    expect(required).toEqual([false, true])
    const sauceItem = response.body.items.find(
      ({ name }: { name: string }) => name === sauce.name,
    )
    expect(sauceItem.reviewMealIds).toEqual([secondMeal?.id])
  })

  test('writes nothing, not even when a review is required', async () => {
    const context = await world()
    const recipe = await context.dish({
      ingredients: [
        ingredient('noodles', 100),
        ingredient('sauce', 50, { allergens: ['PEANUT'] }),
      ],
    })
    await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)
    await context.peopleApi
      .restrictions('allergies')
      .add(context.personId, PEANUT_ALLERGY)
    const stored = () =>
      Promise.all([
        context.prisma.mealPlan.findUniqueOrThrow({
          where: { id: context.plan.id },
        }),
        context.prisma.planMeal.findMany({
          where: { planId: context.plan.id },
          include: { portions: true },
        }),
      ])
    const before = await stored()

    const response = await context.plansApi.shoppingList(context.plan.id)

    expect(response.body.meals[0].review.required).toBe(true)
    expect(await stored()).toEqual(before)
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
