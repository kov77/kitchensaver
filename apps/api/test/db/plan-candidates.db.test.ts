import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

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
  type IngredientSpec,
  type PlanningRecipeSpec,
  publishPlanningRecipe,
} from '../support/planning-recipes.js'

const SLOT = { mealDate: '2026-12-07', mealType: 'SNACK' } as const

const SLOT_QUERY = `?mealDate=${SLOT.mealDate}&mealType=${SLOT.mealType}`

const peanutAllergy = {
  status: 'HAS_ALLERGIES',
  items: [{ allergenCode: 'PEANUT' }],
} as const

function createPlan(
  plansApi: Parameters<typeof createDinnerPlan>[0],
  participantIds: string[],
  extra: object = {},
) {
  return createDinnerPlan(plansApi, participantIds, {
    mealTypes: ['SNACK'],
    ...extra,
  })
}

function ingredient(name: string, rest: Partial<IngredientSpec> = {}) {
  return { name: `${name} ${randomUUID()}`, ...rest }
}

async function world() {
  const context = await setup()
  const { prisma } = context
  const dish = (changes: Partial<PlanningRecipeSpec> = {}) =>
    publishPlanningRecipe(prisma, {
      mealType: 'SNACK',
      kcalPerServing: 200,
      totalMinutes: 1,
      ingredients: [ingredient('rice'), ingredient('chicken')],
      ...changes,
    })
  return { ...context, dish }
}

function candidateIds(
  body: { candidates: { candidateId: string }[] },
  mine: readonly { id: string }[],
) {
  const own = new Set(mine.map(({ id }) => id))
  return body.candidates
    .map(({ candidateId }) => candidateId)
    .filter((id) => own.has(id))
}

describe('GET /plans/:id/candidates', () => {
  test('lists the dishes that fit, with the portion, the badge and the recipe', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const slow = await dish({ totalMinutes: 3 })
    const quick = await dish({ totalMinutes: 1 })
    const medium = await dish({ totalMinutes: 2 })
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      mealDate: '2026-12-07',
      mealType: 'SNACK',
    })
    expect(candidateIds(response.body, [quick, medium, slow])).toEqual([
      quick.id,
      medium.id,
      slow.id,
    ])
    const [first] = response.body.candidates
    expect(first).toMatchObject({
      candidateId: quick.id,
      recipe: {
        recipeVersionId: quick.id,
        title: quick.title,
        totalMinutes: 1,
      },
      servingsNeeded: 1,
      extraPortions: 0,
      warnings: [],
    })
    expect(first.portions).toEqual([
      {
        personId,
        name: 'Anna',
        factor: 1,
        kcal: 200,
        targetKcal: 200,
        deviationRatio: 0,
        bound: null,
        verdict: 'NO_KNOWN_CONFLICT',
        badge: {
          allergens: [],
          mayContainAllergens: [],
          possibleAllergens: [],
          unverifiedIngredientIds: [],
        },
      },
    ])
  })

  test('offers only one of several dishes with the same technique and structure', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const pasta = [
      await dish({ technique: 'SIMMER', structure: 'PASTA' }),
      await dish({ technique: 'SIMMER', structure: 'PASTA' }),
      await dish({ technique: 'SIMMER', structure: 'PASTA' }),
    ]
    const stew = await dish({ technique: 'SIMMER', structure: 'STEW' })
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    const own = candidateIds(response.body, [...pasta, stew])
    expect(own).toContain(stew.id)
    expect(
      own.filter((id) => pasta.some((entry) => entry.id === id)),
    ).toHaveLength(1)
    expect(response.body.candidates.length).toBeLessThanOrEqual(3)
  })

  test('ranks a dish the account marked Not For Me below an equal one, for that account only', async () => {
    const { prisma, server, user, otherUser, peopleApi, plansApi, dish } =
      await world()
    const first = await dish({ technique: 'BAKE', structure: 'PLATE' })
    const second = await dish({ technique: 'SIMMER', structure: 'STEW' })
    const { recipeId } = await prisma.recipeVersion.findUniqueOrThrow({
      where: { id: first.id },
      select: { recipeId: true },
    })
    const { recipeId: secondRecipeId } =
      await prisma.recipeVersion.findUniqueOrThrow({
        where: { id: second.id },
        select: { recipeId: true },
      })
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])
    const order = async () =>
      candidateIds((await plansApi.candidates(plan.id, SLOT_QUERY)).body, [
        first,
        second,
      ])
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

    const unmarked = await order()
    await otherDisliked.add(secondRecipeId)
    const afterOtherAccount = await order()
    await disliked.add(recipeId)
    const afterOwnMark = await order()

    expect(unmarked).toEqual([first.id, second.id])
    expect(afterOtherAccount).toEqual(unmarked)
    expect(afterOwnMark).toEqual([second.id, first.id])
  })

  test('uses the calorie override of the plan for the portion', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const recipe = await dish()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId], {
      kcalOverrides: [{ personId, dailyKcal: 1500 }],
      extraPortions: 1,
    })

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    const candidate = response.body.candidates.find(
      ({ candidateId }: { candidateId: string }) => candidateId === recipe.id,
    )
    expect(candidate.portions[0]).toMatchObject({
      targetKcal: 150,
      factor: 0.75,
      kcal: 150,
    })
  })

  test('rounds the portion numbers of a candidate at the output edge', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const recipe = await dish({ kcalPerServing: 331 })
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId], {
      kcalOverrides: [{ personId, dailyKcal: 1500 }],
      extraPortions: 1,
    })

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    const candidate = response.body.candidates.find(
      ({ candidateId }: { candidateId: string }) => candidateId === recipe.id,
    )
    expect(candidate.portions[0]).toMatchObject({
      factor: 0.5,
      kcal: 166,
      targetKcal: 150,
      deviationRatio: 0.103,
      bound: 'MIN',
    })
  })

  test('leaves out a dish that holds an allergen of the snapshot', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const safe = await dish()
    const peanut = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    const personId = await createReadyPerson(
      peopleApi,
      undefined,
      'Anna',
      peanutAllergy,
    )
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    expect(candidateIds(response.body, [safe, peanut])).toEqual([safe.id])
    expect(response.body.excluded).toContainEqual(
      expect.objectContaining({ reason: 'BLOCKED_BY_RESTRICTION' }),
    )
  })

  test('also honours an allergy that was added to the profile after the plan was made', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const safe = await dish()
    const peanut = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])
    const before = await plansApi.candidates(plan.id, SLOT_QUERY)
    await peopleApi
      .restrictions('allergies')
      .add(personId, { allergenCode: 'PEANUT' })

    const after = await plansApi.candidates(plan.id, SLOT_QUERY)

    expect(candidateIds(before.body, [safe, peanut]).sort()).toEqual(
      [safe.id, peanut.id].sort(),
    )
    expect(candidateIds(after.body, [safe, peanut])).toEqual([safe.id])
  })

  test('also honours a never include item that was added after the plan was made', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const mushrooms = ingredient('mushrooms')
    const withMushrooms = await dish({
      ingredients: [ingredient('pasta'), mushrooms],
    })
    const without = await dish()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])
    await peopleApi
      .restrictions('exclusions')
      .add(personId, { ingredientName: mushrooms.name })

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    expect(candidateIds(response.body, [withMushrooms, without])).toEqual([
      without.id,
    ])
  })

  test('keeps a restriction that the profile has dropped since the plan was made', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const peanut = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    const personId = await createReadyPerson(
      peopleApi,
      undefined,
      'Anna',
      peanutAllergy,
    )
    const plan = await createPlan(plansApi, [personId])
    const listed = await peopleApi.restrictions('allergies').list(personId)
    await peopleApi
      .restrictions('allergies')
      .remove(personId, listed.body[0].id)

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    expect(candidateIds(response.body, [peanut])).toEqual([])
  })

  test('shows an unverified ingredient to a person with nothing to avoid, but not to an allergic one', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const unverified = ingredient('pesto', { possibleAllergens: ['MILK'] })
    const recipe = await dish({
      ingredients: [ingredient('pasta'), unverified],
    })
    const free = await createReadyPerson(
      peopleApi,
      undefined,
      'Anna',
      undefined,
      [],
    )
    const freePlan = await createPlan(plansApi, [free])
    const allergic = await createReadyPerson(
      peopleApi,
      undefined,
      'Bob',
      peanutAllergy,
    )
    const allergicPlan = await createPlan(plansApi, [allergic])

    const forFree = await plansApi.candidates(freePlan.id, SLOT_QUERY)
    const forAllergic = await plansApi.candidates(allergicPlan.id, SLOT_QUERY)

    const shown = forFree.body.candidates.find(
      ({ candidateId }: { candidateId: string }) => candidateId === recipe.id,
    )
    expect(shown.portions[0].badge).toMatchObject({
      possibleAllergens: ['MILK'],
      unverifiedIngredientIds: ['ingredient-1'],
    })
    expect(candidateIds(forAllergic.body, [recipe])).toEqual([])
  })

  test('applies the cooking time limit of the plan up to the minute', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const atLimit = await dish({ totalMinutes: 15 })
    const overLimit = await dish({ totalMinutes: 16 })
    const personId = await createReadyPerson(peopleApi)
    const limited = await createPlan(plansApi, [personId], {
      modes: { maxCookingMinutes: 15 },
    })
    const unlimited = await createPlan(plansApi, [personId])

    const withLimit = await plansApi.candidates(limited.id, SLOT_QUERY)
    const withoutLimit = await plansApi.candidates(unlimited.id, SLOT_QUERY)

    expect(candidateIds(withLimit.body, [atLimit, overLimit])).toEqual([
      atLimit.id,
    ])
    expect(
      candidateIds(withoutLimit.body, [atLimit, overLimit]).sort(),
    ).toEqual([atLimit.id, overLimit.id].sort())
  })

  test('says that nobody was checked when only extra portions are planned', async () => {
    const { plansApi, dish } = await world()
    const known = await dish()
    const unknown = await dish({
      ingredients: [
        ingredient('pasta'),
        ingredient('pesto', { possibleAllergens: ['MILK'] }),
      ],
    })
    const plan = await createPlan(plansApi, [], { extraPortions: 2 })

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    expect(candidateIds(response.body, [known, unknown])).toEqual([known.id])
    const candidate = response.body.candidates.find(
      ({ candidateId }: { candidateId: string }) => candidateId === known.id,
    )
    expect(candidate).toMatchObject({
      portions: [],
      servingsNeeded: 2,
      extraPortions: 2,
      warnings: [{ code: 'NO_RESTRICTIONS_CHECKED' }],
    })
  })

  test('leaves out the dishes that were already shown', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const soup = await dish()
    const salad = await dish()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const first = await plansApi.candidates(plan.id, SLOT_QUERY)
    const withoutSoup = await plansApi.candidates(
      plan.id,
      `${SLOT_QUERY}&excludedCandidateIds=${soup.id}`,
    )
    const withoutBoth = await plansApi.candidates(
      plan.id,
      `${SLOT_QUERY}&excludedCandidateIds=${soup.id}&excludedCandidateIds=${salad.id}`,
    )

    expect(candidateIds(first.body, [soup])).toEqual([soup.id])
    expect(withoutSoup.status).toBe(200)
    expect(candidateIds(withoutSoup.body, [soup, salad])).not.toContain(soup.id)
    expect(withoutBoth.status).toBe(200)
    expect(candidateIds(withoutBoth.body, [soup, salad])).toEqual([])
  })

  test('does not consider recipes of another meal type', async () => {
    const { peopleApi, plansApi, dish } = await world()
    const breakfast = await dish({ mealType: 'BREAKFAST' })
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.candidates(plan.id, SLOT_QUERY)

    expect(candidateIds(response.body, [breakfast])).toEqual([])
  })

  test.each([
    ['a day before the plan starts', '?mealDate=2026-12-06&mealType=SNACK'],
    ['a day after the plan ends', '?mealDate=2026-12-10&mealType=SNACK'],
    [
      'a meal type that the plan does not have',
      '?mealDate=2026-12-07&mealType=LUNCH',
    ],
  ])('refuses %s', async (_name, query) => {
    const { peopleApi, plansApi } = await world()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.candidates(plan.id, query)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_SLOT_NOT_IN_PLAN')
  })

  test.each([
    ['no day', '?mealType=SNACK'],
    ['no meal type', '?mealDate=2026-12-07'],
    ['a day that does not exist', '?mealDate=2026-02-30&mealType=SNACK'],
    ['an unknown meal type', '?mealDate=2026-12-07&mealType=BRUNCH'],
    ['a day with a time', '?mealDate=2026-12-07T10:00:00Z&mealType=SNACK'],
    [
      'an excluded id that is not a uuid',
      `${SLOT_QUERY}&excludedCandidateIds=not-a-uuid`,
    ],
    [
      'more than thirty excluded ids',
      SLOT_QUERY +
        Array.from(
          { length: 31 },
          () => `&excludedCandidateIds=${randomUUID()}`,
        ).join(''),
    ],
  ])('rejects %s', async (_name, query) => {
    const { peopleApi, plansApi } = await world()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.candidates(plan.id, query)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('answers 404 for the plan of another account and 401 without a token', async () => {
    const { peopleApi, plansApi, otherPlansApi, server } = await world()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const other = await otherPlansApi.candidates(plan.id, SLOT_QUERY)
    const anonymous = await request(server).get(
      `/api/v1/plans/${plan.id}/candidates${SLOT_QUERY}`,
    )
    const unknown = await plansApi.candidates(randomUUID(), SLOT_QUERY)
    const notUuid = await plansApi.candidates('not-a-uuid', SLOT_QUERY)

    expect([
      other.status,
      anonymous.status,
      unknown.status,
      notUuid.status,
    ]).toEqual([404, 401, 404, 404])
    expect(other.body.code).toBe('PLAN_NOT_FOUND')
  })

  test('does not change the plan', async () => {
    const { peopleApi, plansApi, dish } = await world()
    await dish()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    await plansApi.candidates(plan.id, SLOT_QUERY)

    const stored = await plansApi.get(plan.id)
    expect(stored.body).toMatchObject({ revision: 1, meals: [] })
  })
})

describe('POST /plans/:id/select-candidate', () => {
  async function planWithDinner(extra: object = {}) {
    const context = await world()
    const recipe = await context.dish()
    const personId = await createReadyPerson(context.peopleApi)
    const plan = await createPlan(context.plansApi, [personId], extra)
    return { ...context, recipe, personId, plan }
  }

  test('saves the meal and the portions and raises the revision once', async () => {
    const { plansApi, recipe, personId, plan } = await planWithDinner()

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ revision: 2, status: 'DRAFT' })
    expect(response.body.meals).toEqual([
      {
        id: expect.any(String),
        mealDate: '2026-12-07',
        mealType: 'SNACK',
        status: 'PLANNED',
        recipe: expect.objectContaining({
          recipeVersionId: recipe.id,
          title: recipe.title,
        }),
        servingsNeeded: 1,
        portions: [
          {
            personId,
            factor: 1,
            kcal: 200,
            targetKcal: 200,
            deviationRatio: 0,
            bound: null,
          },
        ],
      },
    ])
    const stored = await plansApi.get(plan.id)
    expect(stored.body.meals).toEqual(response.body.meals)
  })

  test('saves a meal for a plan that has only extra portions', async () => {
    const { plansApi, dish, prisma } = await world()
    const recipe = await dish()
    const plan = await createPlan(plansApi, [], { extraPortions: 2 })

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })

    expect(response.status).toBe(200)
    expect(response.body.meals[0]).toMatchObject({
      servingsNeeded: 2,
      portions: [],
    })
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(1)
  })

  test('counts the extra portions in the servings', async () => {
    const { plansApi, recipe, plan } = await planWithDinner({
      extraPortions: 3,
    })

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })

    expect(response.body.meals[0].servingsNeeded).toBe(4)
  })

  test('replaces the dish of the slot when another one is chosen', async () => {
    const { plansApi, dish, recipe, plan, prisma } = await planWithDinner()
    const other = await dish({ totalMinutes: 2 })
    await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 2,
      ...SLOT,
      candidateId: other.id,
    })

    expect(response.body.revision).toBe(3)
    expect(response.body.meals).toHaveLength(1)
    expect(response.body.meals[0].recipe.recipeVersionId).toBe(other.id)
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(1)
    expect(
      await prisma.mealParticipantPortion.count({ where: { planId: plan.id } }),
    ).toBe(1)
  })

  test('refuses a stale revision and writes nothing', async () => {
    const { plansApi, recipe, plan, prisma } = await planWithDinner()
    await plansApi.patch(plan.id, { revision: 1, label: 'Changed' })

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })

    expect(response.status).toBe(409)
    expect(response.body).toMatchObject({
      code: 'PLAN_REVISION_CONFLICT',
      details: { currentRevision: 2 },
    })
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
  })

  test('answers 404 for the plan of another account and 401 without a token when a candidate is selected', async () => {
    const { otherPlansApi, recipe, plan, server } = await planWithDinner()
    const body = { revision: 1, ...SLOT, candidateId: recipe.id }

    const other = await otherPlansApi.selectCandidate(plan.id, body)
    const anonymous = await request(server)
      .post(`/api/v1/plans/${plan.id}/select-candidate`)
      .send(body)

    expect([other.status, anonymous.status]).toEqual([404, 401])
  })

  test.each([
    ['no candidate', { candidateId: undefined }],
    ['a candidate that is not an id', { candidateId: 'rice' }],
    ['a revision of zero', { revision: 0 }],
    ['an unknown field', { extra: true }],
    ['an unknown meal type', { mealType: 'BRUNCH' }],
  ])('rejects %s', async (_name, change) => {
    const { plansApi, recipe, plan } = await planWithDinner()

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
      ...change,
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('refuses a slot outside the plan', async () => {
    const { plansApi, recipe, plan, prisma } = await planWithDinner()

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      mealDate: '2026-12-20',
      mealType: 'SNACK',
      candidateId: recipe.id,
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_SLOT_NOT_IN_PLAN')
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
  })

  test('refuses a dish that breaks a restriction, even though the id is valid', async () => {
    const context = await world()
    const peanut = await context.dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    const personId = await createReadyPerson(
      context.peopleApi,
      undefined,
      'Anna',
      peanutAllergy,
    )
    const plan = await createPlan(context.plansApi, [personId])

    const response = await context.plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: peanut.id,
    })

    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({
      code: 'PLAN_CANDIDATE_NOT_AVAILABLE',
      details: { reason: 'BLOCKED_BY_RESTRICTION' },
    })
    expect(
      await context.prisma.planMeal.count({ where: { planId: plan.id } }),
    ).toBe(0)
  })

  test('refuses a dish that became unsafe after the list was shown', async () => {
    const { plansApi, peopleApi, dish } = await world()
    const peanutDish = await dish({
      ingredients: [
        ingredient('noodles'),
        ingredient('sauce', { allergens: ['PEANUT'] }),
      ],
    })
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])
    const shown = await plansApi.candidates(plan.id, SLOT_QUERY)
    await peopleApi
      .restrictions('allergies')
      .add(personId, { allergenCode: 'PEANUT' })

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: peanutDish.id,
    })

    expect(candidateIds(shown.body, [peanutDish])).toEqual([peanutDish.id])
    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_CANDIDATE_NOT_AVAILABLE')
  })

  test('refuses a recipe that does not exist', async () => {
    const { plansApi, plan } = await planWithDinner()

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: randomUUID(),
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_CANDIDATE_NOT_AVAILABLE')
  })

  test('refuses a recipe of another meal type', async () => {
    const { plansApi, dish, plan } = await planWithDinner()
    const breakfast = await dish({ mealType: 'BREAKFAST' })

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: breakfast.id,
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_CANDIDATE_NOT_AVAILABLE')
  })

  test('refuses a recipe that cannot serve that many portions', async () => {
    const { plansApi, dish, plan } = await planWithDinner({ extraPortions: 5 })
    const small = await dish({ servings: { base: 1, min: 1, max: 2 } })

    const response = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: small.id,
    })

    expect(response.status).toBe(422)
    expect(response.body.details).toEqual({ reason: 'SERVINGS_OUT_OF_RANGE' })
  })

  test('lets one of two simultaneous choices win and refuses the other', async () => {
    const { plansApi, dish, recipe, plan, prisma } = await planWithDinner()
    const other = await dish({ totalMinutes: 2 })

    const [first, second] = await Promise.all([
      plansApi.selectCandidate(plan.id, {
        revision: 1,
        ...SLOT,
        candidateId: recipe.id,
      }),
      plansApi.selectCandidate(plan.id, {
        revision: 1,
        ...SLOT,
        candidateId: other.id,
      }),
    ])

    expect([first.status, second.status].sort()).toEqual([200, 409])
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(1)
    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(stored.currentRevision).toBe(2)
  })
})

describe('the meals of a plan when the plan changes', () => {
  async function planWithMeal() {
    const context = await world()
    const recipe = await context.dish()
    const personId = await createReadyPerson(context.peopleApi)
    const second = await createReadyPerson(context.peopleApi, undefined, 'Bob')
    const plan = await createPlan(context.plansApi, [personId], {
      extraPortions: 1,
    })
    const chosen = await context.plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })
    return { ...context, recipe, personId, second, plan, chosen }
  }

  test.each([
    ['the label', { label: 'Friday snack' }],
    ['the status', { status: 'SAVED' }],
    ['the modes', { modes: { variety: true } }],
    ['the time zone', { timezone: 'UTC' }],
  ])('keeps the meals when only %s changes', async (_name, change) => {
    const { plansApi, plan } = await planWithMeal()

    const response = await plansApi.patch(plan.id, { revision: 2, ...change })

    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(3)
    expect(response.body.meals).toHaveLength(1)
  })

  test('keeps the meals when a save changes nothing', async () => {
    const { plansApi, plan } = await planWithMeal()

    const response = await plansApi.patch(plan.id, {
      revision: 2,
      extraPortions: 1,
    })

    expect(response.body.revision).toBe(2)
    expect(response.body.meals).toHaveLength(1)
  })

  test.each([
    ['the extra portions', { extraPortions: 2 }],
    ['the start of the period', { periodStart: '2026-12-08' }],
    ['the number of days', { days: 5 }],
    ['the meal types', { mealTypes: ['SNACK', 'LUNCH'] }],
  ])(
    'removes the meals when %s changes, in one step with the revision',
    async (_name, change) => {
      const { plansApi, plan, prisma } = await planWithMeal()

      const response = await plansApi.patch(plan.id, { revision: 2, ...change })

      expect(response.status).toBe(200)
      expect(response.body.revision).toBe(3)
      expect(response.body.meals).toEqual([])
      expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(
        0,
      )
      expect(
        await prisma.mealParticipantPortion.count({
          where: { planId: plan.id },
        }),
      ).toBe(0)
    },
  )

  test('removes the meals when a person joins, leaves or gets another calorie target', async () => {
    const first = await planWithMeal()
    const joined = await first.plansApi.patch(first.plan.id, {
      revision: 2,
      addParticipantIds: [first.second],
    })

    const second = await planWithMeal()
    const left = await second.plansApi.patch(second.plan.id, {
      revision: 2,
      removeParticipantIds: [second.personId],
    })

    const third = await planWithMeal()
    const overridden = await third.plansApi.patch(third.plan.id, {
      revision: 2,
      kcalOverrides: [{ personId: third.personId, dailyKcal: 1800 }],
    })

    expect([joined.body.meals, left.body.meals, overridden.body.meals]).toEqual(
      [[], [], []],
    )
  })
})
