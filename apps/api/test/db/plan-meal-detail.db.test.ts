import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import type {
  PrismaClient,
  RetiredReason,
} from '../../src/generated/prisma/client.js'
import { archivePlan, MEAL_TOTALS } from '../support/plan-fixtures.js'
import {
  createPlan as createDinnerPlan,
  createReadyPerson,
  setup,
} from '../support/plan-api.js'
import {
  createRecipeMarksClient,
  RECIPE_MARK_PATHS,
} from '../support/recipe-marks-client.js'
import {
  type PlanningRecipeSpec,
  publishPlanningRecipe,
} from '../support/planning-recipes.js'
import { storeCatalogImage } from '../support/catalog.js'

const SLOT = { mealDate: '2026-12-07', mealType: 'SNACK' } as const

function ingredient(name: string, rest: object = {}) {
  return { name: `${name} ${randomUUID()}`, ...rest }
}

function retire(
  prisma: PrismaClient,
  recipeVersionId: string,
  retiredReason: RetiredReason,
) {
  return prisma.recipeVersion.update({
    where: { id: recipeVersionId },
    data: { status: 'RETIRED', retiredAt: new Date(), retiredReason },
  })
}

async function storeMeal(
  prisma: PrismaClient,
  { planId, accountId }: { planId: string; accountId: string },
  recipeVersionId: string,
  personIds: string[],
) {
  const meal = await prisma.planMeal.create({
    data: {
      planId,
      accountId,
      recipeVersionId,
      mealDate: new Date(SLOT.mealDate),
      mealType: SLOT.mealType,
    },
  })
  await prisma.mealParticipantPortion.createMany({
    data: personIds.map((personId) => ({
      planMealId: meal.id,
      planId,
      personId,
      factor: 1,
      nutritionTotals: MEAL_TOTALS,
    })),
  })
  return meal.id
}

async function world() {
  const context = await setup()
  const { prisma, plansApi, peopleApi } = context
  const dish = (changes: Partial<PlanningRecipeSpec> = {}) =>
    publishPlanningRecipe(prisma, {
      mealType: 'SNACK',
      kcalPerServing: 200,
      totalMinutes: 1,
      steps: ['Chop everything.', 'Cook it through.'],
      ingredients: [
        ingredient('rice', { displayAmount: 0.5, displayUnit: 'cup' }),
        ingredient('chicken', { grams: 150, safeTemperatureF: 165 }),
      ],
      ...changes,
    })
  const choose = async (
    participantIds: string[],
    recipeId: string,
    extra: object = {},
  ) => {
    const plan = await createDinnerPlan(plansApi, participantIds, {
      mealTypes: ['SNACK'],
      ...extra,
    })
    const response = await plansApi.selectCandidate(plan.id, {
      revision: plan.revision,
      ...SLOT,
      candidateId: recipeId,
    })
    expect(response.status).toBe(200)
    return { plan, mealId: response.body.meals[0].id as string }
  }
  const personWithMeal = async (
    changes: Partial<PlanningRecipeSpec> = {},
    extra: object = {},
  ) => {
    const personId = await createReadyPerson(peopleApi)
    const recipe = await dish(changes)
    return { personId, recipe, ...(await choose([personId], recipe.id, extra)) }
  }
  return { ...context, dish, choose, personWithMeal }
}

describe('GET /plans/:id/meals/:mealId', () => {
  test('returns the stored version with the portion, scaled quantities, steps and sources', async () => {
    const { plansApi, recipe, personId, plan, mealId } = await world().then(
      async (context) => ({
        ...context,
        ...(await context.personWithMeal({}, { extraPortions: 2 })),
      }),
    )

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.status).toBe(200)
    const [portion] = response.body.portions
    const servingsNeeded = portion.factor + 2
    expect(response.body).toMatchObject({
      id: mealId,
      planId: plan.id,
      planStatus: 'DRAFT',
      planRevision: 2,
      mealDate: '2026-12-07',
      mealType: 'SNACK',
      status: 'PLANNED',
      extraPortions: 2,
      servingsNeeded,
      scale: servingsNeeded / 2,
      recipe: {
        recipeVersionId: recipe.id,
        title: recipe.title,
        status: 'PUBLISHED',
        servings: 2,
      },
    })
    expect(portion).toMatchObject({
      personId,
      name: 'Anna',
      kcal: expect.any(Number),
      proteinG: Math.round(30 * portion.factor * 10) / 10,
      fatG: Math.round(15 * portion.factor * 10) / 10,
      carbsG: Math.round(50 * portion.factor * 10) / 10,
      check: { status: 'CHECKED', verdict: 'NO_KNOWN_CONFLICT' },
    })
    const [rice, chicken] = response.body.ingredients
    expect(rice).toMatchObject({
      localId: 'ingredient-0',
      form: 'RAW',
      totalGrams: Math.round(100 * (servingsNeeded / 2) * 10) / 10,
      displayAmount: Math.round(0.5 * (servingsNeeded / 2) * 1000) / 1000,
      displayUnit: 'cup',
      safety: null,
      source: { isEstimate: false },
    })
    expect(chicken).toMatchObject({
      totalGrams: Math.round(150 * (servingsNeeded / 2) * 10) / 10,
      safety: { minInternalTempF: 165, productClass: 'poultry' },
    })
    expect(
      response.body.steps.map(({ text }: { text: string }) => text),
    ).toEqual(['Chop everything.', 'Cook it through.'])
    expect(response.body.instructionsWithheld).toBe(false)
    expect(response.body.nutrition).toMatchObject({
      perServing: { kcal: 200, proteinG: 30, fatG: 15, carbsG: 50 },
      provenance: {
        method: 'RECIPE_COMPUTED',
        missingValueCount: 0,
        estimatedIngredientIds: [],
        portionEngineVersion: 1,
      },
    })
    expect(response.body.review).toMatchObject({
      required: false,
      reasons: [],
      warnings: ['EXTRA_PORTIONS_NOT_CHECKED'],
    })
    expect(typeof response.body.review.checkedAt).toBe('string')
  })

  test('shows the pictures of the recipe version and of its foods', async () => {
    const { prisma, plansApi, recipe, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )
    const recipeImage = await storeCatalogImage(prisma, {
      recipeVersionId: recipe.id,
    })
    const [firstLine] = await prisma.recipeIngredient.findMany({
      where: { recipeVersionId: recipe.id },
      orderBy: { position: 'asc' },
    })
    if (!firstLine) throw new Error('The recipe has no ingredient')
    const foodImage = await storeCatalogImage(prisma, {
      foodKey: firstLine.foodKey,
      foodRevision: firstLine.foodRevision,
    })

    const meal = await plansApi.meal(plan.id, mealId)
    const detail = await plansApi.get(plan.id)

    expect(meal.body.recipe.images).toEqual([recipeImage])
    expect(meal.body.ingredients[0].images).toEqual([foodImage])
    expect(meal.body.ingredients[1].images).toEqual([])
    expect(detail.body.meals[0].recipe.images).toEqual([recipeImage])
  })

  test('rounds the stored portion totals at the output edge and leaves the stored snapshot raw', async () => {
    const { prisma, plansApi, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )
    const rawTotals = {
      kcal: 512.3333333333333,
      targetKcal: 700.5,
      deviationRatio: -0.0744444,
      bound: null,
    }
    await prisma.mealParticipantPortion.updateMany({
      where: { planMealId: mealId },
      data: { nutritionTotals: rawTotals },
    })

    const meal = await plansApi.meal(plan.id, mealId)
    const detail = await plansApi.get(plan.id)

    const rounded = { kcal: 512, targetKcal: 701, deviationRatio: -0.074 }
    expect(meal.body.portions[0]).toMatchObject(rounded)
    expect(detail.body.meals[0].portions[0]).toMatchObject(rounded)
    const stored = await prisma.mealParticipantPortion.findFirstOrThrow({
      where: { planMealId: mealId },
    })
    expect(stored.nutritionTotals).toEqual(rawTotals)
  })

  test('rounds the scale and the nutrition of a serving at the output edge', async () => {
    const { plansApi, plan, mealId } = await world().then(async (context) => ({
      ...context,
      ...(await context.personWithMeal({
        kcalPerServing: 205.5,
        servings: { base: 3, min: 1, max: 6 },
      })),
    }))

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.status).toBe(200)
    expect(response.body.scale).toBe(0.333)
    expect(response.body.nutrition.perServing).toMatchObject({ kcal: 206 })
  })

  test('reads nothing into the plan: revision and snapshots stay as they were', async () => {
    const { plansApi, prisma, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )
    const before = await plansApi.get(plan.id)
    const snapshotsBefore = await prisma.planParticipant.findMany({
      where: { planId: plan.id },
    })

    await plansApi.meal(plan.id, mealId)

    const after = await plansApi.get(plan.id)
    expect(after.body.revision).toBe(before.body.revision)
    expect(after.body.updatedAt).toBe(before.body.updatedAt)
    expect(
      await prisma.planParticipant.findMany({ where: { planId: plan.id } }),
    ).toEqual(snapshotsBefore)
  })

  test('applies an allergy added to the profile after the plan was made, without changing the snapshot', async () => {
    const { peopleApi, plansApi, prisma, personId, plan, mealId } =
      await world().then(async (context) => {
        const personId = await createReadyPerson(context.peopleApi)
        const recipe = await context.dish({
          ingredients: [
            ingredient('rice'),
            ingredient('sauce', { allergens: ['PEANUT'] }),
          ],
        })
        return {
          ...context,
          personId,
          ...(await context.choose([personId], recipe.id)),
        }
      })
    await peopleApi
      .restrictions('allergies')
      .add(personId, { allergenCode: 'PEANUT' })

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.status).toBe(200)
    expect(response.body.portions[0].check).toMatchObject({
      status: 'CHECKED',
      verdict: 'BLOCKED',
    })
    expect(response.body.review).toMatchObject({
      required: true,
      reasons: [{ code: 'BLOCKED_BY_RESTRICTION', personId }],
    })
    const [participant] = await prisma.planParticipant.findMany({
      where: { planId: plan.id },
    })
    expect(participant?.restrictionsSnapshot).toMatchObject({
      allergies: [],
    })
  })

  test('asks for a review when an ingredient of unverified composition meets an allergic person', async () => {
    const { plansApi, peopleApi, prisma, user, dish } = await world()
    const personId = await createReadyPerson(peopleApi)
    const recipe = await dish({
      ingredients: [
        ingredient('rice'),
        ingredient('mix', { possibleAllergens: ['PEANUT'] }),
      ],
    })
    const plan = await createDinnerPlan(plansApi, [personId], {
      mealTypes: ['SNACK'],
    })
    const mealId = await storeMeal(
      prisma,
      { planId: plan.id, accountId: user.accountId },
      recipe.id,
      [personId],
    )
    await peopleApi
      .restrictions('allergies')
      .add(personId, { allergenCode: 'PEANUT' })

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.status).toBe(200)
    expect(response.body.portions[0].check.verdict).not.toBe(
      'NO_KNOWN_CONFLICT',
    )
    expect(response.body.review.required).toBe(true)
    expect(response.body.review.reasons).toHaveLength(1)
    expect(response.body.review.reasons[0].personId).toBe(personId)
  })

  test('asks for a verification when the allergy answer of the profile became unknown', async () => {
    const { peopleApi, plansApi, personId, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )
    const changed = await peopleApi.setAllergyStatus(personId, {
      status: 'UNKNOWN',
      warningAcknowledged: true,
    })
    expect(changed.status).toBe(200)

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.body.portions[0].check.verdict).toBe('NEEDS_VERIFICATION')
    expect(response.body.review).toMatchObject({
      required: true,
      reasons: [{ code: 'NEEDS_VERIFICATION', personId }],
    })
  })

  test('applies a never include item added to the profile after the plan was made', async () => {
    const { peopleApi, plansApi, dish, choose } = await world()
    const personId = await createReadyPerson(peopleApi)
    const sauce = ingredient('peanut sauce')
    const recipe = await dish({
      ingredients: [ingredient('rice'), sauce],
    })
    const { plan, mealId } = await choose([personId], recipe.id)
    await peopleApi
      .restrictions('exclusions')
      .add(personId, { ingredientName: sauce.name })

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.body.portions[0].check.verdict).toBe('BLOCKED')
    expect(response.body.review).toMatchObject({
      required: true,
      reasons: [{ code: 'BLOCKED_BY_RESTRICTION', personId }],
    })
  })

  test('shows the stored meal of a retired recipe and asks for a review', async () => {
    const { plansApi, prisma, recipe, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )
    await retire(prisma, recipe.id, 'SUPERSEDED')

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.status).toBe(200)
    expect(response.body.recipe).toMatchObject({
      recipeVersionId: recipe.id,
      status: 'RETIRED',
    })
    expect(response.body.review).toMatchObject({
      required: true,
      reasons: [{ code: 'RECIPE_NOT_PUBLISHED', personId: null }],
    })
    expect(response.body.steps).toHaveLength(2)
    expect(response.body.instructionsWithheld).toBe(false)
  })

  test('withholds the steps of a recipe retired for a safety defect', async () => {
    const { plansApi, prisma, recipe, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )
    await retire(prisma, recipe.id, 'SAFETY_DEFECT')

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.status).toBe(200)
    expect(response.body.instructionsWithheld).toBe(true)
    expect(response.body.steps).toEqual([])
    expect(response.body.review.required).toBe(true)
  })

  test('does not check anybody for a plan of extra portions only and warns about it', async () => {
    const { plansApi, dish, choose } = await world()
    const verified = await dish()
    const withVerified = await choose([], verified.id, { extraPortions: 2 })

    const verifiedResponse = await plansApi.meal(
      withVerified.plan.id,
      withVerified.mealId,
    )

    expect(verifiedResponse.body.portions).toEqual([])
    expect(verifiedResponse.body.servingsNeeded).toBe(2)
    expect(verifiedResponse.body.review).toMatchObject({
      required: false,
      warnings: ['NO_RESTRICTIONS_CHECKED', 'EXTRA_PORTIONS_NOT_CHECKED'],
    })
  })

  test('flags an unverified ingredient when nobody can be checked', async () => {
    const { plansApi, prisma, user, dish } = await world()
    const recipe = await dish({
      ingredients: [
        ingredient('rice'),
        ingredient('mix', { possibleAllergens: ['WHEAT'] }),
      ],
    })
    const plan = await createDinnerPlan(plansApi, [], {
      mealTypes: ['SNACK'],
      extraPortions: 2,
    })
    const mealId = await storeMeal(
      prisma,
      { planId: plan.id, accountId: user.accountId },
      recipe.id,
      [],
    )

    const response = await plansApi.meal(plan.id, mealId)

    expect(response.body.review).toMatchObject({
      required: true,
      reasons: [{ code: 'NEEDS_VERIFICATION', personId: null }],
    })
  })

  test('still reads an archived plan, marks it as not checked and survives a deleted person', async () => {
    const { plansApi, peopleApi, personId, plan, mealId, prisma } =
      await world().then(async (context) => ({
        ...context,
        ...(await context.personWithMeal()),
      }))
    await archivePlan(prisma, plan.id)

    const archived = await plansApi.meal(plan.id, mealId)

    expect(archived.status).toBe(200)
    expect(archived.body.planStatus).toBe('ARCHIVED')
    expect(archived.body.portions[0].check).toEqual({
      status: 'NOT_CHECKED',
      verdict: null,
      badge: null,
    })
    expect(archived.body.review).toMatchObject({
      required: true,
      reasons: [{ code: 'PLAN_ARCHIVED', personId: null }],
      checkedAt: null,
    })

    expect((await peopleApi.remove(personId)).status).toBe(204)
    const afterDeletion = await plansApi.meal(plan.id, mealId)
    expect(afterDeletion.status).toBe(200)
    expect(afterDeletion.body.portions).toEqual([])
  })

  test('keeps accounts apart: another account gets 404 for the plan and the meal', async () => {
    const { otherPlansApi, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )

    const response = await otherPlansApi.meal(plan.id, mealId)

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('PLAN_NOT_FOUND')
  })

  test('refuses a meal of another plan, an unknown meal and malformed ids', async () => {
    const { plansApi, peopleApi, dish, choose, plan, mealId } =
      await world().then(async (context) => ({
        ...context,
        ...(await context.personWithMeal()),
      }))
    const personId = await createReadyPerson(peopleApi, undefined, 'Second')
    const second = await choose([personId], (await dish()).id)

    const wrongPlan = await plansApi.meal(second.plan.id, mealId)
    const unknown = await plansApi.meal(plan.id, randomUUID())
    const malformedMeal = await plansApi.meal(plan.id, 'not-a-uuid')
    const malformedPlan = await plansApi.meal('not-a-uuid', mealId)

    expect(wrongPlan.status).toBe(404)
    expect(wrongPlan.body.code).toBe('PLAN_MEAL_NOT_FOUND')
    expect(unknown.body.code).toBe('PLAN_MEAL_NOT_FOUND')
    expect(malformedMeal.body.code).toBe('PLAN_MEAL_NOT_FOUND')
    expect(malformedPlan.body.code).toBe('PLAN_NOT_FOUND')
  })

  test('forgets a meal that was replaced by another dish', async () => {
    const { plansApi, dish, plan, mealId } = await world().then(
      async (context) => ({ ...context, ...(await context.personWithMeal()) }),
    )
    const other = await dish()
    const replaced = await plansApi.selectCandidate(plan.id, {
      revision: 2,
      ...SLOT,
      candidateId: other.id,
    })
    expect(replaced.status).toBe(200)

    const stale = await plansApi.meal(plan.id, mealId)
    const current = await plansApi.meal(plan.id, replaced.body.meals[0].id)

    expect(stale.body.code).toBe('PLAN_MEAL_NOT_FOUND')
    expect(current.body.recipe.recipeVersionId).toBe(other.id)
  })

  test('tells whether the account marked the recipe, and only for its own account', async () => {
    const { plansApi, server, user, otherUser, plan, mealId } =
      await world().then(async (context) => ({
        ...context,
        ...(await context.personWithMeal()),
      }))
    const first = await plansApi.meal(plan.id, mealId)
    const { recipeId } = first.body.recipe
    const favorites = createRecipeMarksClient(
      server,
      user,
      RECIPE_MARK_PATHS.favorite,
    )
    const disliked = createRecipeMarksClient(
      server,
      user,
      RECIPE_MARK_PATHS.disliked,
    )
    const otherDisliked = createRecipeMarksClient(
      server,
      otherUser,
      RECIPE_MARK_PATHS.disliked,
    )
    await otherDisliked.add(recipeId)

    const unmarked = await plansApi.meal(plan.id, mealId)
    await favorites.add(recipeId)
    const favorite = await plansApi.meal(plan.id, mealId)
    await disliked.add(recipeId)
    const notForMe = await plansApi.meal(plan.id, mealId)

    expect(unmarked.body.recipeMark).toBeNull()
    expect(favorite.body.recipeMark).toBe('FAVORITE')
    expect(notForMe.body.recipeMark).toBe('NOT_FOR_ME')
  })

  test('answers 401 to an anonymous request', async () => {
    const { server } = await setup()

    const response = await request(server).get(
      `/api/v1/plans/${randomUUID()}/meals/${randomUUID()}`,
    )

    expect(response.status).toBe(401)
  })
})
