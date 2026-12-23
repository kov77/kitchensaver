import { randomUUID } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import { createReadyPerson, setup } from '../support/plan-api.js'
import { archivePlan } from '../support/plan-fixtures.js'
import { publishPlanningRecipe } from '../support/planning-recipes.js'

const PEANUT_ALLERGY = { allergenCode: 'PEANUT' } as const

const DAYS = 2

const FIRST_DAY = '2026-12-07'

function peanutDish(prisma: Parameters<typeof publishPlanningRecipe>[0]) {
  return publishPlanningRecipe(prisma, {
    mealType: 'SNACK',
    kcalPerServing: 200,
    totalMinutes: 1,
    ingredients: [
      { name: `rice ${randomUUID()}`, grams: 200 },
      { name: `sauce ${randomUUID()}`, grams: 40, allergens: ['PEANUT'] },
    ],
  })
}

async function journey() {
  const context = await setup()
  const { prisma, peopleApi, plansApi } = context
  await peanutDish(prisma)
  await peanutDish(prisma)
  const personId = await createReadyPerson(peopleApi)
  const body = {
    participantIds: [personId],
    periodStart: FIRST_DAY,
    days: DAYS,
    timezone: 'Europe/Kyiv',
    mealTypes: ['SNACK'],
  }
  const key = randomUUID()

  const created = await plansApi.create(body, key)
  const repeated = await plansApi.create(body, key)
  const draftList = await plansApi.list()
  const menus = await plansApi.menus(created.body.id)
  const variant = menus.body.variants[0]
  const chosen = variant.slots.map(
    ({ mealDate, mealType, candidateId }: Record<string, string>) => ({
      mealDate,
      mealType,
      candidateId,
    }),
  )
  const selected = await plansApi.selectMenu(created.body.id, {
    revision: menus.body.revision,
    meals: chosen,
  })
  const saved = await plansApi.patch(created.body.id, {
    revision: selected.body.revision,
    status: 'SAVED',
  })
  return {
    ...context,
    personId,
    body,
    key,
    created,
    repeated,
    draftList,
    menus,
    variant,
    chosen,
    selected,
    saved,
  }
}

describe('the plan journey of the app', () => {
  test('creates a draft once, even when the same request is sent twice', async () => {
    const { created, repeated, draftList } = await journey()

    expect(created.status).toBe(201)
    expect(repeated.body.id).toBe(created.body.id)
    expect(draftList.body.items).toHaveLength(1)
    expect(draftList.body.items[0]).toMatchObject({
      id: created.body.id,
      status: 'DRAFT',
      mealCount: 0,
      revision: 1,
    })
  })

  test('proposes a filled menu for every day of the plan', async () => {
    const { menus, variant } = await journey()

    expect(menus.status).toBe(200)
    expect(menus.body.revision).toBe(1)
    expect(variant.slots).toHaveLength(DAYS)
    for (const slot of variant.slots) {
      expect(slot.status).toBe('FILLED')
    }
  })

  test('stores the chosen menu in one step and saves the plan', async () => {
    const { selected, saved, chosen } = await journey()

    expect(selected.status).toBe(200)
    expect(selected.body.revision).toBe(2)
    expect(selected.body.meals).toHaveLength(chosen.length)
    expect(saved.status).toBe(200)
    expect(saved.body).toMatchObject({
      status: 'SAVED',
      revision: 3,
      mealCount: DAYS,
    })
  })

  test('answers a repeated create request with the plan as it is after saving', async () => {
    const { plansApi, body, key, created, prisma, user } = await journey()

    const repeated = await plansApi.create(body, key)

    expect(repeated.status).toBe(201)
    expect(repeated.body).toMatchObject({
      id: created.body.id,
      status: 'SAVED',
      revision: 3,
      mealCount: DAYS,
    })
    expect(
      await prisma.mealPlan.count({ where: { accountId: user.accountId } }),
    ).toBe(1)
  })

  test('lists the saved plan with its number of meals and opens a meal without a review', async () => {
    const { plansApi, created, saved } = await journey()

    const list = await plansApi.list()
    const meal = await plansApi.meal(created.body.id, saved.body.meals[0].id)

    expect(list.body.items[0]).toMatchObject({
      status: 'SAVED',
      mealCount: DAYS,
    })
    expect(meal.status).toBe(200)
    expect(meal.body.review.required).toBe(false)
  })

  test('builds the shopping list of the stored meals with nothing to review', async () => {
    const { plansApi, created, saved } = await journey()

    const response = await plansApi.shoppingList(created.body.id)

    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(saved.body.revision)
    expect(response.body.meals).toHaveLength(DAYS)
    expect(response.body.items.length).toBeGreaterThan(0)
    for (const { review } of response.body.meals) {
      expect(review.required).toBe(false)
    }
    for (const item of response.body.items) {
      expect(item.reviewMealIds).toEqual([])
      expect(item.requiredG).toBeGreaterThan(0)
    }
  })

  test('asks for a review of meals and food when an allergy is added after saving', async () => {
    const { plansApi, peopleApi, personId, created, saved } = await journey()
    await peopleApi.restrictions('allergies').add(personId, PEANUT_ALLERGY)

    const list = await plansApi.shoppingList(created.body.id)
    const meal = await plansApi.meal(created.body.id, saved.body.meals[0].id)
    const detail = await plansApi.get(created.body.id)

    for (const { review } of list.body.meals) {
      expect(review).toMatchObject({
        required: true,
        reasons: [{ code: 'BLOCKED_BY_RESTRICTION', personId }],
      })
    }
    const sauces = list.body.items.filter(({ name }: { name: string }) =>
      name.startsWith('sauce'),
    )
    expect(sauces.length).toBeGreaterThan(0)
    for (const { reviewMealIds } of sauces) {
      expect(reviewMealIds.length).toBeGreaterThan(0)
    }
    expect(meal.body.review.required).toBe(true)
    expect(detail.body.revision).toBe(saved.body.revision)
  })

  test('asks for a review of every meal once the plan is archived', async () => {
    const { plansApi, created, prisma } = await journey()
    await archivePlan(prisma, created.body.id)

    const response = await plansApi.shoppingList(created.body.id)

    expect(response.status).toBe(200)
    for (const { review } of response.body.meals) {
      expect(review).toMatchObject({
        required: true,
        reasons: [{ code: 'PLAN_ARCHIVED' }],
        checkedAt: null,
      })
    }
  })

  test('shows nothing of the plan to another account', async () => {
    const { otherPlansApi, created, chosen, saved } = await journey()
    const mealId = saved.body.meals[0].id

    const responses = await Promise.all([
      otherPlansApi.get(created.body.id),
      otherPlansApi.menus(created.body.id),
      otherPlansApi.selectMenu(created.body.id, { revision: 3, meals: chosen }),
      otherPlansApi.shoppingList(created.body.id),
      otherPlansApi.meal(created.body.id, mealId),
      otherPlansApi.remove(created.body.id, '?revision=1'),
    ])
    const list = await otherPlansApi.list('?status=all')

    expect(responses.map(({ status }) => status)).toEqual([
      404, 404, 404, 404, 404, 404,
    ])
    expect(list.body.items).toEqual([])
  })
})
