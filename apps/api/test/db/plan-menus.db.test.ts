import { randomUUID } from 'node:crypto'

import { MEAL_TYPES, MENU_LIMITS } from '@kitchensaver/nutrition'
import request from 'supertest'
import { describe, expect, test } from 'vitest'

import { MAX_EXCLUDED_CANDIDATES_PER_SLOT } from '../../src/plans/constants.js'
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

const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09'] as const

const [FIRST_DAY, SECOND_DAY, THIRD_DAY] = DAYS

const PEANUT_ALLERGY = { allergenCode: 'PEANUT' } as const

function slot(mealDate: string) {
  return { mealDate, mealType: 'SNACK' } as const
}

function createPlan(
  plansApi: Parameters<typeof createDinnerPlan>[0],
  participantIds: string[],
) {
  return createDinnerPlan(plansApi, participantIds, { mealTypes: ['SNACK'] })
}

function ingredient(name: string, rest: Partial<IngredientSpec> = {}) {
  return { name: `${name} ${randomUUID()}`, ...rest }
}

async function world() {
  const context = await setup()
  const { prisma, peopleApi, plansApi } = context
  const dish = (changes: Partial<PlanningRecipeSpec> = {}) =>
    publishPlanningRecipe(prisma, {
      mealType: 'SNACK',
      kcalPerServing: 200,
      totalMinutes: 1,
      ingredients: [ingredient('rice'), ingredient('chicken')],
      ...changes,
    })
  const personId = await createReadyPerson(peopleApi)
  const plan = await createPlan(plansApi, [personId])
  return { ...context, dish, personId, plan }
}

interface MenuSlot {
  mealDate: string
  status: string
  locked?: boolean
  candidateId?: string
  reason?: string
}

function slotsOf(body: { variants: { slots: MenuSlot[] }[] }) {
  return body.variants.flatMap(({ slots }) => slots)
}

describe('GET /plans/:id/menus', () => {
  test('proposes a variant with a slot for every meal of the plan and one list of recipes', async () => {
    const { plansApi, dish, personId, plan } = await world()
    await dish()

    const response = await plansApi.menus(plan.id)

    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(1)
    expect(response.body.variants.length).toBeGreaterThanOrEqual(1)
    for (const variant of response.body.variants) {
      expect(variant.slots.map(({ mealDate }: MenuSlot) => mealDate)).toEqual(
        DAYS,
      )
    }
    const [first] = response.body.variants[0].slots
    expect(first).toMatchObject({
      mealType: 'SNACK',
      status: 'FILLED',
      locked: false,
      servingsNeeded: 1,
      warnings: [],
      portions: [
        expect.objectContaining({
          personId,
          name: 'Anna',
          factor: 1,
          verdict: 'NO_KNOWN_CONFLICT',
        }),
      ],
    })
    const recipeIds = response.body.recipes.map(
      ({ recipeVersionId }: { recipeVersionId: string }) => recipeVersionId,
    )
    expect(new Set(recipeIds).size).toBe(recipeIds.length)
    expect(response.body.recipes).toContainEqual(
      expect.objectContaining({ kcalPerServing: 200 }),
    )
    expect(
      slotsOf(response.body).map(({ candidateId }) => candidateId),
    ).toSatisfy((ids: string[]) => ids.every((id) => recipeIds.includes(id)))
    expect(response.body.pools).toEqual([
      expect.objectContaining({
        mealType: 'SNACK',
        eligibleCount: expect.any(Number),
        excluded: expect.any(Array),
      }),
    ])
  })

  test.each([1, 2, 3])('returns at most %i variants', async (variants) => {
    const { plansApi, dish, plan } = await world()
    await dish()

    const response = await plansApi.menus(plan.id, `?variants=${variants}`)

    expect(response.status).toBe(200)
    expect(response.body.variants.length).toBeGreaterThanOrEqual(1)
    expect(response.body.variants.length).toBeLessThanOrEqual(variants)
  })

  test('keeps the meals already in the plan unless asked not to', async () => {
    const { plansApi, dish, plan } = await world()
    const kept = await dish()
    await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...slot(SECOND_DAY),
      candidateId: kept.id,
    })

    const keeping = await plansApi.menus(plan.id, '?variants=1')
    const ignoring = await plansApi.menus(plan.id, '?keepMeals=false')

    const lockedSlots = slotsOf(keeping.body).filter(({ locked }) => locked)
    expect(lockedSlots).toEqual([
      expect.objectContaining({
        mealDate: SECOND_DAY,
        status: 'FILLED',
        candidateId: kept.id,
      }),
    ])
    expect(slotsOf(ignoring.body).some(({ locked }) => locked)).toBe(false)
  })

  test('leaves a stored meal unfilled when its dish is no longer allowed', async () => {
    const { plansApi, peopleApi, dish, personId, plan } = await world()
    const peanutDish = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...slot(FIRST_DAY),
      candidateId: peanutDish.id,
    })
    await peopleApi.restrictions('allergies').add(personId, PEANUT_ALLERGY)

    const response = await plansApi.menus(plan.id, '?variants=1')

    expect(response.status).toBe(200)
    const [variant] = response.body.variants
    expect(variant.slots[0]).toEqual({
      mealDate: FIRST_DAY,
      mealType: 'SNACK',
      status: 'UNFILLED',
      reason: 'LOCKED_RECIPE_NOT_ELIGIBLE',
    })
  })

  test('never offers a dish with an allergen of a participant', async () => {
    const { plansApi, peopleApi, dish, personId, plan } = await world()
    await dish()
    const peanutDish = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    await peopleApi.restrictions('allergies').add(personId, PEANUT_ALLERGY)

    const response = await plansApi.menus(plan.id)

    const offered = slotsOf(response.body).map(({ candidateId }) => candidateId)
    expect(offered).not.toContain(peanutDish.id)
    expect(offered.length).toBeGreaterThan(0)
    expect(response.body.pools[0].excluded).toContainEqual(
      expect.objectContaining({ reason: 'BLOCKED_BY_RESTRICTION' }),
    )
  })

  test('does not offer a dish with an unverified ingredient to a person with an allergy', async () => {
    const { plansApi, peopleApi, dish, personId, plan } = await world()
    await dish()
    const unverified = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('pesto', { possibleAllergens: ['MILK'] }),
      ],
    })
    await peopleApi.restrictions('allergies').add(personId, PEANUT_ALLERGY)

    const response = await plansApi.menus(plan.id)

    expect(
      slotsOf(response.body).map(({ candidateId }) => candidateId),
    ).not.toContain(unverified.id)
    expect(response.body.pools[0].excluded).toContainEqual(
      expect.objectContaining({ reason: 'NEEDS_VERIFICATION' }),
    )
  })

  test('does not change the plan', async () => {
    const { plansApi, dish, plan } = await world()
    await dish()

    await plansApi.menus(plan.id)

    const stored = await plansApi.get(plan.id)
    expect(stored.body).toMatchObject({ revision: 1, meals: [] })
  })

  test.each([
    ['no variants', '?variants=0'],
    ['too many variants', '?variants=4'],
    ['variants that are not a number', '?variants=many'],
    ['a fraction of variants', '?variants=1.5'],
    ['a keepMeals that is not a boolean', '?keepMeals=maybe'],
  ])('rejects %s', async (_name, query) => {
    const { plansApi, plan } = await world()

    const response = await plansApi.menus(plan.id, query)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('answers 404 for the plan of another account and 401 without a token', async () => {
    const { otherPlansApi, plansApi, plan, server } = await world()

    const other = await otherPlansApi.menus(plan.id)
    const anonymous = await request(server).get(
      `/api/v1/plans/${plan.id}/menus`,
    )
    const unknown = await plansApi.menus(randomUUID())
    const notUuid = await plansApi.menus('not-a-uuid')

    expect([
      other.status,
      anonymous.status,
      unknown.status,
      notUuid.status,
    ]).toEqual([404, 401, 404, 404])
    expect(other.body.code).toBe('PLAN_NOT_FOUND')
  })

  test('limits how often one account can ask for a menu', async () => {
    const { plansApi, otherPlansApi, plan } = await world()
    const STRICT_LIMIT = 5

    const statuses = []
    for (let sent = 0; sent <= STRICT_LIMIT; sent++) {
      statuses.push((await plansApi.menus(plan.id)).status)
    }

    expect(statuses.slice(0, STRICT_LIMIT)).toEqual(
      Array(STRICT_LIMIT).fill(200),
    )
    expect(statuses[STRICT_LIMIT]).toBe(429)
    expect((await otherPlansApi.menus(plan.id)).status).toBe(404)
  })
})

describe('POST /plans/:id/select-menu', () => {
  test('saves several meals with their portions and raises the revision once', async () => {
    const { plansApi, dish, personId, plan } = await world()
    const first = await dish()
    const second = await dish()

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [
        { ...slot(FIRST_DAY), candidateId: first.id },
        { ...slot(THIRD_DAY), candidateId: second.id },
      ],
    })

    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(2)
    expect(response.body.meals).toEqual([
      expect.objectContaining({
        mealDate: FIRST_DAY,
        status: 'PLANNED',
        recipe: expect.objectContaining({ recipeVersionId: first.id }),
        servingsNeeded: 1,
        portions: [expect.objectContaining({ personId, factor: 1, kcal: 200 })],
      }),
      expect.objectContaining({
        mealDate: THIRD_DAY,
        recipe: expect.objectContaining({ recipeVersionId: second.id }),
      }),
    ])
    const stored = await plansApi.get(plan.id)
    expect(stored.body.meals).toEqual(response.body.meals)
  })

  test('gives every written meal the portions of its own dish for every participant', async () => {
    const { plansApi, peopleApi, dish, personId } = await world()
    const secondPersonId = await createReadyPerson(peopleApi, undefined, 'Ben')
    const plan = await createPlan(plansApi, [personId, secondPersonId])
    const kcalByDay = new Map<string, number>([
      [FIRST_DAY, 150],
      [SECOND_DAY, 200],
      [THIRD_DAY, 250],
    ])
    const meals = await Promise.all(
      [...kcalByDay].map(async ([mealDate, kcalPerServing]) => ({
        ...slot(mealDate),
        candidateId: (await dish({ kcalPerServing })).id,
      })),
    )

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals,
    })

    expect(response.status).toBe(200)
    expect(response.body.meals).toHaveLength(3)
    const expectOwnPortions = ({
      mealDate,
      portions,
    }: {
      mealDate: string
      portions: { personId: string; factor: number; kcal: number }[]
    }) => {
      expect(portions.map((portion) => portion.personId).sort()).toEqual(
        [personId, secondPersonId].sort(),
      )
      for (const { factor, kcal } of portions) {
        expect(kcal / factor).toBeCloseTo(kcalByDay.get(mealDate) ?? 0, -1)
      }
    }
    response.body.meals.forEach(expectOwnPortions)
  })

  test('replaces only the chosen slots', async () => {
    const { plansApi, dish, plan } = await world()
    const old = await dish()
    const replacement = await dish()
    const untouched = await dish()
    await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...slot(FIRST_DAY),
      candidateId: old.id,
    })
    const before = await plansApi.selectCandidate(plan.id, {
      revision: 2,
      ...slot(THIRD_DAY),
      candidateId: untouched.id,
    })
    const untouchedMealId = before.body.meals.find(
      ({ mealDate }: { mealDate: string }) => mealDate === THIRD_DAY,
    ).id

    const response = await plansApi.selectMenu(plan.id, {
      revision: 3,
      meals: [
        { ...slot(FIRST_DAY), candidateId: replacement.id },
        { ...slot(SECOND_DAY), candidateId: replacement.id },
      ],
    })

    expect(response.status).toBe(200)
    expect(
      response.body.meals.map(
        ({
          mealDate,
          recipe,
        }: {
          mealDate: string
          recipe: { recipeVersionId: string }
        }) => [mealDate, recipe.recipeVersionId],
      ),
    ).toEqual([
      [FIRST_DAY, replacement.id],
      [SECOND_DAY, replacement.id],
      [THIRD_DAY, untouched.id],
    ])
    expect(response.body.meals[2].id).toBe(untouchedMealId)
    expect(
      response.body.meals.map(
        ({ portions }: { portions: unknown[] }) => portions.length,
      ),
    ).toEqual([1, 1, 1])
    expect(response.body.revision).toBe(4)
  })

  test('saves the plan together with its meals in one request', async () => {
    const { plansApi, dish, plan } = await world()
    const recipe = await dish()

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [{ ...slot(FIRST_DAY), candidateId: recipe.id }],
      status: 'SAVED',
    })

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ status: 'SAVED', revision: 2 })
    const stored = await plansApi.get(plan.id)
    expect(stored.body).toMatchObject({ status: 'SAVED', revision: 2 })
    expect(stored.body.meals).toHaveLength(1)
  })

  test('keeps a saved plan saved when its meals are chosen again with the saved status', async () => {
    const { plansApi, dish, plan } = await world()
    const recipe = await dish()
    await plansApi.patch(plan.id, { revision: 1, status: 'SAVED' })

    const response = await plansApi.selectMenu(plan.id, {
      revision: 2,
      meals: [{ ...slot(FIRST_DAY), candidateId: recipe.id }],
      status: 'SAVED',
    })

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ status: 'SAVED', revision: 3 })
  })

  test('refuses to move an active plan back to saved and writes nothing', async () => {
    const { plansApi, prisma, dish, plan } = await world()
    const recipe = await dish()
    await plansApi.patch(plan.id, { revision: 1, status: 'SAVED' })
    await plansApi.patch(plan.id, { revision: 2, status: 'ACTIVE' })

    const response = await plansApi.selectMenu(plan.id, {
      revision: 3,
      meals: [{ ...slot(FIRST_DAY), candidateId: recipe.id }],
      status: 'SAVED',
    })

    expect(response.status).toBe(409)
    expect(response.body).toMatchObject({
      code: 'PLAN_STATUS_TRANSITION_INVALID',
    })
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
    const stored = await plansApi.get(plan.id)
    expect(stored.body).toMatchObject({ status: 'ACTIVE', revision: 3 })
  })

  test.each(['DRAFT', 'ACTIVE', 'saved'])(
    'refuses the status %s when a menu is chosen',
    async (status) => {
      const { plansApi, dish, plan } = await world()
      const recipe = await dish()

      const response = await plansApi.selectMenu(plan.id, {
        revision: 1,
        meals: [{ ...slot(FIRST_DAY), candidateId: recipe.id }],
        status,
      })

      expect(response.status).toBe(422)
      expect(response.body.code).toBe('VALIDATION_FAILED')
    },
  )

  test('refuses a stale revision and writes nothing', async () => {
    const { plansApi, prisma, dish, plan } = await world()
    const recipe = await dish()
    await plansApi.patch(plan.id, { revision: 1, label: 'Changed' })

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [{ ...slot(FIRST_DAY), candidateId: recipe.id }],
    })

    expect(response.status).toBe(409)
    expect(response.body).toMatchObject({
      code: 'PLAN_REVISION_CONFLICT',
      details: { currentRevision: 2 },
    })
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
  })

  test('answers 404 for the plan of another account and 401 without a token when a menu is selected', async () => {
    const { plansApi, otherPlansApi, dish, plan, server } = await world()
    const recipe = await dish()
    const body = {
      revision: 1,
      meals: [{ ...slot(FIRST_DAY), candidateId: recipe.id }],
    }

    const other = await otherPlansApi.selectMenu(plan.id, body)
    const anonymous = await request(server)
      .post(`/api/v1/plans/${plan.id}/select-menu`)
      .send(body)

    expect([other.status, anonymous.status]).toEqual([404, 401])
    const stored = await plansApi.get(plan.id)
    expect(stored.body).toMatchObject({ revision: 1, meals: [] })
  })

  test.each([
    ['no meals', () => ({ revision: 1, meals: [] })],
    [
      'an unknown field',
      (candidateId: string) => ({
        revision: 1,
        meals: [{ ...slot(FIRST_DAY), candidateId }],
        extra: true,
      }),
    ],
    [
      'a revision of zero',
      (candidateId: string) => ({
        revision: 0,
        meals: [{ ...slot(FIRST_DAY), candidateId }],
      }),
    ],
    [
      'a candidate that is not an id',
      () => ({
        revision: 1,
        meals: [{ ...slot(FIRST_DAY), candidateId: 'rice' }],
      }),
    ],
    [
      'an unknown meal type',
      (candidateId: string) => ({
        revision: 1,
        meals: [{ mealDate: FIRST_DAY, mealType: 'BRUNCH', candidateId }],
      }),
    ],
    [
      'a date that does not exist',
      (candidateId: string) => ({
        revision: 1,
        meals: [{ ...slot('2026-02-30'), candidateId }],
      }),
    ],
  ])('rejects %s', async (_name, buildBody) => {
    const { plansApi, dish, plan } = await world()
    const recipe = await dish()

    const response = await plansApi.selectMenu(plan.id, buildBody(recipe.id))

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('rejects the same slot twice and more meals than a plan can hold', async () => {
    const { plansApi, dish, plan } = await world()
    const recipe = await dish()
    const meal = { ...slot(FIRST_DAY), candidateId: recipe.id }
    const tooMany = Array.from(
      { length: MENU_LIMITS.maxSlots + 1 },
      (_unused, day) => ({
        ...slot(`2027-01-${String(day + 1).padStart(2, '0')}`),
        candidateId: recipe.id,
      }),
    )

    const duplicated = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [meal, meal],
    })
    const oversized = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: tooMany,
    })

    expect([duplicated.status, oversized.status]).toEqual([422, 422])
    expect([duplicated.body.code, oversized.body.code]).toEqual([
      'VALIDATION_FAILED',
      'VALIDATION_FAILED',
    ])
  })

  test('refuses a slot outside the plan and writes nothing', async () => {
    const { plansApi, prisma, dish, plan } = await world()
    const recipe = await dish()

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [
        { ...slot(FIRST_DAY), candidateId: recipe.id },
        { ...slot('2026-12-10'), candidateId: recipe.id },
      ],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_SLOT_NOT_IN_PLAN')
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
  })

  test('writes nothing when one of the dishes breaks a restriction', async () => {
    const { plansApi, peopleApi, prisma, dish, personId, plan } = await world()
    const safe = await dish()
    const peanutDish = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    await peopleApi.restrictions('allergies').add(personId, PEANUT_ALLERGY)

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [
        { ...slot(FIRST_DAY), candidateId: safe.id },
        { ...slot(SECOND_DAY), candidateId: peanutDish.id },
      ],
    })

    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({
      code: 'PLAN_CANDIDATE_NOT_AVAILABLE',
      details: {
        reason: 'BLOCKED_BY_RESTRICTION',
        mealDate: SECOND_DAY,
        mealType: 'SNACK',
      },
    })
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
    const stored = await plansApi.get(plan.id)
    expect(stored.body.revision).toBe(1)
  })

  test('refuses a dish with an unverified ingredient for a person with an allergy', async () => {
    const { plansApi, peopleApi, prisma, dish, personId, plan } = await world()
    const unverified = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('pesto', { possibleAllergens: ['MILK'] }),
      ],
    })
    await peopleApi.restrictions('allergies').add(personId, PEANUT_ALLERGY)

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [{ ...slot(FIRST_DAY), candidateId: unverified.id }],
    })

    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({
      code: 'PLAN_CANDIDATE_NOT_AVAILABLE',
      details: { reason: 'NEEDS_VERIFICATION' },
    })
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
  })

  test('saves every slot of a full week in one request', async () => {
    const { plansApi, peopleApi, prisma, dish } = await world()
    const recipes = new Map(
      await Promise.all(
        MEAL_TYPES.map(
          async (mealType) =>
            [mealType, await dish({ mealType, kcalPerServing: 100 })] as const,
        ),
      ),
    )
    const personId = await createReadyPerson(peopleApi)
    const plan = await createDinnerPlan(plansApi, [personId], {
      days: 7,
      mealTypes: [...MEAL_TYPES],
    })
    const meals = MEAL_TYPES.flatMap((mealType) =>
      Array.from({ length: 7 }, (_unused, day) => ({
        mealDate: `2026-12-${String(day + 7).padStart(2, '0')}`,
        mealType,
        candidateId: recipes.get(mealType)?.id,
      })),
    )

    const response = await plansApi.selectMenu(plan.id, { revision: 1, meals })

    expect(meals).toHaveLength(MENU_LIMITS.maxSlots)
    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(2)
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(
      MENU_LIMITS.maxSlots,
    )
  })

  test('refuses a dish that does not exist, with the slot in the details', async () => {
    const { plansApi, plan } = await world()

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [{ ...slot(THIRD_DAY), candidateId: randomUUID() }],
    })

    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({
      code: 'PLAN_CANDIDATE_NOT_AVAILABLE',
      details: { mealDate: THIRD_DAY, mealType: 'SNACK' },
    })
  })

  test('refuses a dish of another meal type', async () => {
    const { plansApi, prisma, dish, plan } = await world()
    const breakfast = await dish({ mealType: 'BREAKFAST' })

    const response = await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [{ ...slot(FIRST_DAY), candidateId: breakfast.id }],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_CANDIDATE_NOT_AVAILABLE')
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
  })
})

describe('POST /plans/:id/preview-replacements', () => {
  async function plannedWorld() {
    const context = await world()
    const { plansApi, dish, plan } = context
    const first = await dish()
    const second = await dish()
    await plansApi.selectMenu(plan.id, {
      revision: 1,
      meals: [
        { ...slot(FIRST_DAY), candidateId: first.id },
        { ...slot(SECOND_DAY), candidateId: second.id },
      ],
    })
    return { ...context, first, second }
  }

  function storedMeals(
    prisma: Awaited<ReturnType<typeof world>>['prisma'],
    planId: string,
  ) {
    return prisma.planMeal.findMany({
      where: { planId },
      select: { mealDate: true, recipeVersionId: true },
      orderBy: { mealDate: 'asc' },
    })
  }

  test('proposes a new dish only for the target slots and stores nothing', async () => {
    const { plansApi, prisma, dish, plan, first } = await plannedWorld()
    await dish()
    const before = await storedMeals(prisma, plan.id)

    const response = await plansApi.previewReplacements(plan.id, {
      revision: 2,
      targetSlots: [slot(FIRST_DAY)],
    })

    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(2)
    expect(response.body.slots).toEqual([
      expect.objectContaining({
        ...slot(FIRST_DAY),
        status: 'FILLED',
        locked: false,
      }),
    ])
    const [proposed] = response.body.slots
    expect(proposed.candidateId).not.toBe(first.id)
    expect(response.body.recipes).toEqual([
      expect.objectContaining({
        recipeVersionId: proposed.candidateId,
        kcalPerServing: expect.any(Number),
      }),
    ])
    expect(await storedMeals(prisma, plan.id)).toEqual(before)
    expect((await plansApi.get(plan.id)).body.revision).toBe(2)
  })

  test('leaves out the dishes the app already showed for a slot', async () => {
    const { plansApi, dish, plan, first } = await plannedWorld()
    const shown = await dish()
    await dish()

    const response = await plansApi.previewReplacements(plan.id, {
      revision: 2,
      targetSlots: [{ ...slot(FIRST_DAY), excludedCandidateIds: [shown.id] }],
    })

    expect(response.status).toBe(200)
    expect([first.id, shown.id]).not.toContain(
      response.body.slots[0].candidateId,
    )
  })

  test('refuses a stale revision and a slot outside the plan', async () => {
    const { plansApi, plan } = await plannedWorld()

    const stale = await plansApi.previewReplacements(plan.id, {
      revision: 1,
      targetSlots: [slot(FIRST_DAY)],
    })
    const outside = await plansApi.previewReplacements(plan.id, {
      revision: 2,
      targetSlots: [{ mealDate: FIRST_DAY, mealType: 'DINNER' }],
    })

    expect([stale.status, outside.status]).toEqual([409, 422])
    expect([stale.body.code, outside.body.code]).toEqual([
      'PLAN_REVISION_CONFLICT',
      'PLAN_SLOT_NOT_IN_PLAN',
    ])
  })

  test('fills an empty target slot and replaces several slots at once', async () => {
    const { plansApi, plan } = await plannedWorld()

    const response = await plansApi.previewReplacements(plan.id, {
      revision: 2,
      targetSlots: [slot(THIRD_DAY), slot(FIRST_DAY)],
    })

    expect(response.status).toBe(200)
    expect(
      response.body.slots.map(({ mealDate, status }: MenuSlot) => [
        mealDate,
        status,
      ]),
    ).toEqual([
      [FIRST_DAY, 'FILLED'],
      [THIRD_DAY, 'FILLED'],
    ])
  })

  test('never proposes a dish with an allergen of a participant', async () => {
    const { plansApi, peopleApi, dish, personId, plan } = await plannedWorld()
    const peanutDish = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    await peopleApi.restrictions('allergies').add(personId, PEANUT_ALLERGY)

    const response = await plansApi.previewReplacements(plan.id, {
      revision: 2,
      targetSlots: DAYS.map(slot),
    })

    expect(response.status).toBe(200)
    expect(
      response.body.slots.map(({ candidateId }: MenuSlot) => candidateId),
    ).not.toContain(peanutDish.id)
  })

  test.each([
    ['no target slot', { revision: 1, targetSlots: [] }],
    [
      'the same slot twice',
      { revision: 1, targetSlots: [slot(FIRST_DAY), slot(FIRST_DAY)] },
    ],
    [
      'more excluded ids than the limit',
      {
        revision: 1,
        targetSlots: [
          {
            ...slot(FIRST_DAY),
            excludedCandidateIds: Array.from(
              { length: MAX_EXCLUDED_CANDIDATES_PER_SLOT + 1 },
              () => randomUUID(),
            ),
          },
        ],
      },
    ],
    [
      'an excluded id that is not a uuid',
      {
        revision: 1,
        targetSlots: [{ ...slot(FIRST_DAY), excludedCandidateIds: ['rice'] }],
      },
    ],
    [
      'an unknown field',
      { revision: 1, targetSlots: [slot(FIRST_DAY)], pinned: [] },
    ],
  ])('rejects %s', async (_name, body) => {
    const { plansApi, plan } = await world()

    const response = await plansApi.previewReplacements(plan.id, body)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('answers 404 for the plan of another account and 401 without a token when replacements are previewed', async () => {
    const { otherPlansApi, plan, server } = await world()
    const body = { revision: 1, targetSlots: [slot(FIRST_DAY)] }

    const other = await otherPlansApi.previewReplacements(plan.id, body)
    const anonymous = await request(server)
      .post(`/api/v1/plans/${plan.id}/preview-replacements`)
      .send(body)

    expect([other.status, anonymous.status]).toEqual([404, 401])
    expect(other.body.code).toBe('PLAN_NOT_FOUND')
  })
})
