import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import {
  createPlan,
  createReadyPerson,
  planDefaults,
  setup,
} from '../support/plan-api.js'
import { publishPlanningRecipe } from '../support/planning-recipes.js'

const FIRST_DAY = planDefaults.periodStart

async function world() {
  const context = await setup()
  const { prisma, peopleApi } = context
  const recipe = await publishPlanningRecipe(prisma, {
    mealType: 'SNACK',
    kcalPerServing: 200,
    totalMinutes: 1,
    ingredients: [
      { name: `rice ${randomUUID()}`, grams: 200 },
      { name: `chicken ${randomUUID()}`, grams: 100 },
    ],
  })
  const anna = await createReadyPerson(peopleApi, undefined, 'Anna')
  const ben = await createReadyPerson(peopleApi, undefined, 'Ben')
  return { ...context, recipe, anna, ben }
}

type World = Awaited<ReturnType<typeof world>>

async function planWithMeal(
  { plansApi, recipe }: World,
  participantIds: string[],
  extra: object = {},
) {
  const plan = await createPlan(plansApi, participantIds, {
    mealTypes: ['SNACK'],
    ...extra,
  })
  const chosen = await plansApi.selectCandidate(plan.id, {
    revision: plan.revision,
    mealDate: FIRST_DAY,
    mealType: 'SNACK',
    candidateId: recipe.id,
  })
  expect(chosen.status).toBe(200)
  return {
    id: plan.id,
    revision: chosen.body.revision as number,
    mealIds: (chosen.body.meals as { id: string }[]).map(({ id }) => id),
  }
}

async function previewPlans({ peopleApi }: World, personId: string) {
  const response = await peopleApi.removalPreview(personId)
  expect(response.status).toBe(200)
  return (response.body.plans as { planId: string; revision: number }[]).map(
    ({ planId, revision }) => ({ planId, revision }),
  )
}

describe('removing a person who is in plans', () => {
  test('previews every open plan with what will happen to it', async () => {
    const context = await world()
    const { peopleApi, anna, ben } = context
    const shared = await planWithMeal(context, [anna, ben])
    const alone = await planWithMeal(context, [anna])
    const withGuests = await planWithMeal(context, [anna], {
      extraPortions: 2,
    })

    const response = await peopleApi.removalPreview(anna)

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      personId: anna,
      name: 'Anna',
      isLastProfile: false,
    })
    const outcomes = Object.fromEntries(
      response.body.plans.map(
        ({ planId, outcome }: { planId: string; outcome: string }) => [
          planId,
          outcome,
        ],
      ),
    )
    expect(outcomes).toEqual({
      [shared.id]: 'KEEPS_MEALS',
      [alone.id]: 'ARCHIVES_PLAN',
      [withGuests.id]: 'KEEPS_MEALS',
    })
    expect(response.body.plans[0]).toMatchObject({
      periodStart: FIRST_DAY,
      days: planDefaults.days,
      mealCount: 1,
    })
  })

  test('keeps every meal of a shared plan and only drops the person', async () => {
    const context = await world()
    const { peopleApi, plansApi, anna, ben } = context
    const shared = await planWithMeal(context, [anna, ben])

    const removed = await peopleApi.removePerson(anna, {
      plans: await previewPlans(context, anna),
    })

    expect(removed.status).toBe(204)
    const plan = await plansApi.get(shared.id)
    expect(plan.body.status).toBe('DRAFT')
    expect(plan.body.revision).toBe(shared.revision + 1)
    expect(
      plan.body.participants.map(
        ({ personId }: { personId: string }) => personId,
      ),
    ).toEqual([ben])
    expect(plan.body.meals.map(({ id }: { id: string }) => id)).toEqual(
      shared.mealIds,
    )
    const meal = await plansApi.meal(shared.id, shared.mealIds[0] ?? '')
    expect(
      meal.body.portions.map(({ personId }: { personId: string }) => personId),
    ).toEqual([ben])
    expect((await peopleApi.get(anna)).status).toBe(404)
  })

  test('moves a plan the person had alone to the archive with its meals', async () => {
    const context = await world()
    const { peopleApi, plansApi, anna } = context
    const alone = await planWithMeal(context, [anna])

    const removed = await peopleApi.removePerson(anna, {
      plans: await previewPlans(context, anna),
    })

    expect(removed.status).toBe(204)
    const plan = await plansApi.get(alone.id)
    expect(plan.body.status).toBe('ARCHIVED')
    expect(plan.body.participants).toEqual([])
    expect(plan.body.meals.map(({ id }: { id: string }) => id)).toEqual(
      alone.mealIds,
    )
  })

  test('keeps a plan open when only extra portions remain', async () => {
    const context = await world()
    const { peopleApi, plansApi, anna } = context
    const withGuests = await planWithMeal(context, [anna], {
      extraPortions: 2,
    })

    await peopleApi.removePerson(anna, {
      plans: await previewPlans(context, anna),
    })

    const plan = await plansApi.get(withGuests.id)
    expect(plan.body.status).toBe('DRAFT')
    expect(plan.body.extraPortions).toBe(2)
    expect(plan.body.meals).toHaveLength(1)
  })

  test('archives a macro fit plan even when extra portions remain', async () => {
    const context = await world()
    const { peopleApi, plansApi, anna } = context
    const macroPlan = await planWithMeal(context, [anna], {
      extraPortions: 2,
      modes: { macroFit: true },
    })

    const preview = await peopleApi.removalPreview(anna)
    await peopleApi.removePerson(anna, {
      plans: await previewPlans(context, anna),
    })

    expect(preview.body.plans[0].outcome).toBe('ARCHIVES_PLAN')
    expect((await plansApi.get(macroPlan.id)).body.status).toBe('ARCHIVED')
  })

  test('still opens the meal and the shopping list of a plan archived by the removal', async () => {
    const context = await world()
    const { peopleApi, plansApi, anna } = context
    const alone = await planWithMeal(context, [anna])

    await peopleApi.removePerson(anna, {
      plans: await previewPlans(context, anna),
    })

    const meal = await plansApi.meal(alone.id, alone.mealIds[0] ?? '')
    const shopping = await plansApi.shoppingList(alone.id)
    expect(meal.status).toBe(200)
    expect(meal.body.portions).toEqual([])
    expect(shopping.status).toBe(200)
  })

  test('changes nothing when a plan changed after the preview', async () => {
    const context = await world()
    const { peopleApi, plansApi, anna, ben } = context
    const shared = await planWithMeal(context, [anna, ben])
    const plans = await previewPlans(context, anna)
    const saved = await plansApi.patch(shared.id, {
      revision: shared.revision,
      status: 'SAVED',
    })
    expect(saved.status).toBe(200)

    const removed = await peopleApi.removePerson(anna, { plans })

    expect(removed.status).toBe(409)
    expect(removed.body.code).toBe('PERSON_REMOVAL_CHANGED')
    expect(removed.body.details.preview.plans[0].revision).toBe(
      shared.revision + 1,
    )
    expect((await peopleApi.get(anna)).status).toBe(200)
    expect((await plansApi.get(shared.id)).body.participants).toHaveLength(2)
  })

  test('changes nothing when a plan is missing from the request', async () => {
    const context = await world()
    const { peopleApi, anna, ben } = context
    await planWithMeal(context, [anna, ben])
    await planWithMeal(context, [anna])
    const [first] = await previewPlans(context, anna)

    const removed = await peopleApi.removePerson(anna, {
      plans: first ? [first] : [],
    })

    expect(removed.status).toBe(409)
    expect(removed.body.code).toBe('PERSON_REMOVAL_CHANGED')
    expect((await peopleApi.get(anna)).status).toBe(200)
  })

  test('removes the person from archived plans too and keeps their meals', async () => {
    const context = await world()
    const { peopleApi, plansApi, anna, ben } = context
    const archived = await planWithMeal(context, [anna, ben])
    expect((await plansApi.archive(archived.id)).status).toBe(200)

    const removed = await peopleApi.removePerson(anna, { plans: [] })

    expect(removed.status).toBe(204)
    const plan = await plansApi.get(archived.id)
    expect(plan.body.status).toBe('ARCHIVED')
    expect(
      plan.body.participants.map(
        ({ personId }: { personId: string }) => personId,
      ),
    ).toEqual([ben])
    expect(plan.body.meals).toHaveLength(1)
  })

  test('says when the person is the last profile', async () => {
    const context = await setup()
    const anna = await createReadyPerson(context.peopleApi)

    const response = await context.peopleApi.removalPreview(anna)

    expect(response.body).toMatchObject({ isLastProfile: true, plans: [] })
  })

  test('refuses a plan named twice', async () => {
    const context = await world()
    const { peopleApi, anna } = context
    const plan = await planWithMeal(context, [anna])
    const entry = { planId: plan.id, revision: plan.revision }

    const removed = await peopleApi.removePerson(anna, {
      plans: [entry, entry],
    })

    expect(removed.status).toBe(422)
    expect(removed.body.code).toBe('VALIDATION_FAILED')
  })

  test('answers 404 for a person of another account and 401 without a token', async () => {
    const context = await world()
    const { otherPeopleApi, server, anna } = context

    const preview = await otherPeopleApi.removalPreview(anna)
    const removed = await otherPeopleApi.removePerson(anna, { plans: [] })
    const anonymous = await request(server).get(
      `/api/v1/people/${anna}/removal-preview`,
    )

    expect(preview.status).toBe(404)
    expect(removed.status).toBe(404)
    expect(removed.body.code).toBe('PERSON_NOT_FOUND')
    expect(anonymous.status).toBe(401)
    expect((await context.peopleApi.get(anna)).status).toBe(200)
  })
})
