import { randomUUID } from 'node:crypto'

import {
  MILLISECONDS_PER_DAY,
  PRODUCT_CONFIRMATION_VALID_DAYS,
} from '@kitchensaver/nutrition'
import { describe, expect, test } from 'vitest'

import { createPlan, createReadyPerson, setup } from '../support/plan-api.js'
import { publishPlanningRecipe } from '../support/planning-recipes.js'
import {
  confirmationBody,
  createProductConfirmationsClient,
  declarationsOf,
} from '../support/product-confirmations-client.js'

const SLOT = { mealDate: '2026-12-07', mealType: 'DINNER' } as const

const SLOT_QUERY = `?mealDate=${SLOT.mealDate}&mealType=${SLOT.mealType}`

const milkAllergy = {
  status: 'HAS_ALLERGIES',
  items: [{ allergenCode: 'MILK' }],
} as const

const noAllergies = { status: 'NONE', warningAcknowledged: true } as const

async function world(
  person: { allergies?: object; exclusions?: object[] } = {},
) {
  const context = await setup()
  const { prisma, peopleApi, plansApi, server, user, otherUser } = context
  const recipe = await publishPlanningRecipe(prisma, {
    ingredients: [
      { name: `rice ${randomUUID()}` },
      { name: `bread ${randomUUID()}`, possibleAllergens: ['WHEAT'] },
    ],
  })
  const { foodKey } = await prisma.recipeIngredient.findFirstOrThrow({
    where: {
      recipeVersionId: recipe.id,
      foodItem: { allergenKnowledge: 'UNKNOWN' },
    },
  })
  const personId = await createReadyPerson(
    peopleApi,
    undefined,
    'Anna',
    person.allergies ?? milkAllergy,
    person.exclusions ?? [],
  )
  const plan = await createPlan(plansApi, [personId])
  return {
    ...context,
    recipe,
    foodKey,
    personId,
    plan,
    confirmations: createProductConfirmationsClient(server, user),
    otherConfirmations: createProductConfirmationsClient(server, otherUser),
  }
}

async function offered(
  plansApi: Awaited<ReturnType<typeof world>>['plansApi'],
  planId: string,
  recipeId: string,
) {
  const { body } = await plansApi.candidates(planId, SLOT_QUERY)
  return body.candidates.some(
    ({ candidateId }: { candidateId: string }) => candidateId === recipeId,
  )
}

describe('product confirmations in plans', () => {
  test('opens a dish with a brand-dependent product after the label is confirmed and closes it when the confirmation is removed', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world()
    expect(await offered(plansApi, plan.id, recipe.id)).toBe(false)

    expect(
      (await confirmations.confirm(confirmationBody(foodKey))).status,
    ).toBe(200)
    expect(await offered(plansApi, plan.id, recipe.id)).toBe(true)

    await confirmations.remove(foodKey)
    expect(await offered(plansApi, plan.id, recipe.id)).toBe(false)
  })

  test('keeps the dish out when the label declares or may contain the allergen of the person', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world()

    for (const status of ['CONTAINS', 'MAY_CONTAIN'] as const) {
      await confirmations.confirm(
        confirmationBody(foodKey, {
          declarations: declarationsOf({ MILK: status }),
        }),
      )
      expect(await offered(plansApi, plan.id, recipe.id)).toBe(false)
    }
  })

  test('a confirmation of another account does not open the dish', async () => {
    const { plansApi, otherConfirmations, recipe, foodKey, plan } =
      await world()

    await otherConfirmations.confirm(confirmationBody(foodKey))

    expect(await offered(plansApi, plan.id, recipe.id)).toBe(false)
  })

  test('an expired confirmation does not open the dish', async () => {
    const { plansApi, prisma, user, confirmations, recipe, foodKey, plan } =
      await world()
    await confirmations.confirm(confirmationBody(foodKey))
    await prisma.productConfirmation.updateMany({
      where: { accountId: user.accountId },
      data: {
        confirmedAt: new Date(
          Date.now() -
            PRODUCT_CONFIRMATION_VALID_DAYS * MILLISECONDS_PER_DAY -
            1_000,
        ),
      },
    })

    expect(await offered(plansApi, plan.id, recipe.id)).toBe(false)
  })

  test('a never-include item found in the label text keeps the dish out', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world({
      allergies: noAllergies,
      exclusions: [{ ingredientName: 'Gelatin' }],
    })

    await confirmations.confirm(
      confirmationBody(foodKey, { ingredientsText: 'Flour, water, gelatin' }),
    )
    expect(await offered(plansApi, plan.id, recipe.id)).toBe(false)

    await confirmations.confirm(
      confirmationBody(foodKey, { ingredientsText: 'Flour, water' }),
    )
    expect(await offered(plansApi, plan.id, recipe.id)).toBe(true)
  })

  test('opens the dish for a plan without participants only after the label is confirmed', async () => {
    const { plansApi, confirmations, recipe, foodKey } = await world()
    const plan = await createPlan(plansApi, [], { extraPortions: 2 })
    expect(await offered(plansApi, plan.id, recipe.id)).toBe(false)

    await confirmations.confirm(confirmationBody(foodKey))

    expect(await offered(plansApi, plan.id, recipe.id)).toBe(true)
  })

  test('select-candidate checks the confirmation again on fresh data', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world()
    const body = { revision: 1, ...SLOT, candidateId: recipe.id }

    const refused = await plansApi.selectCandidate(plan.id, body)
    await confirmations.confirm(confirmationBody(foodKey))
    const accepted = await plansApi.selectCandidate(plan.id, body)

    expect(refused.status).toBe(422)
    expect(refused.body).toMatchObject({
      code: 'PLAN_CANDIDATE_NOT_AVAILABLE',
      details: { reason: 'NEEDS_VERIFICATION' },
    })
    expect(accepted.status).toBe(200)
  })

  test('select-menu checks the confirmation again on fresh data', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world()
    const body = {
      revision: 1,
      meals: [{ ...SLOT, candidateId: recipe.id }],
    }

    const refused = await plansApi.selectMenu(plan.id, body)
    await confirmations.confirm(confirmationBody(foodKey))
    const accepted = await plansApi.selectMenu(plan.id, body)

    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe('PLAN_CANDIDATE_NOT_AVAILABLE')
    expect(accepted.status).toBe(200)
  })

  test('the menu keeps a saved meal only while its confirmation holds', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world()
    await confirmations.confirm(confirmationBody(foodKey))
    await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })
    const slotOf = async () => {
      const { body } = await plansApi.menus(plan.id, '?variants=1')
      return body.variants[0].slots.find(
        ({ mealDate, mealType }: { mealDate: string; mealType: string }) =>
          mealDate === SLOT.mealDate && mealType === SLOT.mealType,
      )
    }

    const confirmed = await slotOf()
    await confirmations.remove(foodKey)
    const removed = await slotOf()

    expect(confirmed).toMatchObject({
      status: 'FILLED',
      locked: true,
      candidateId: recipe.id,
    })
    expect(removed).toMatchObject({ status: 'UNFILLED' })
  })

  test('a saved meal asks for a review when the confirmation is removed and clears it when the label is confirmed again', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world()
    await confirmations.confirm(confirmationBody(foodKey))
    const saved = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })
    const mealId: string = saved.body.meals[0].id
    const reviewOf = async () => ({
      meal: (await plansApi.meal(plan.id, mealId)).body.review,
      list: (await plansApi.shoppingList(plan.id)).body.meals[0].review,
    })

    const confirmed = await reviewOf()
    await confirmations.remove(foodKey)
    const removed = await reviewOf()
    await confirmations.confirm(confirmationBody(foodKey))
    const again = await reviewOf()

    expect([confirmed.meal.required, confirmed.list.required]).toEqual([
      false,
      false,
    ])
    expect([removed.meal.required, removed.list.required]).toEqual([true, true])
    expect(removed.meal.reasons).toEqual([
      expect.objectContaining({ code: 'NEEDS_VERIFICATION' }),
    ])
    expect([again.meal.required, again.list.required]).toEqual([false, false])
  })

  test('the shopping list asks for the label of exactly the food a saved meal waits for', async () => {
    const { plansApi, confirmations, recipe, foodKey, plan } = await world()
    await confirmations.confirm(confirmationBody(foodKey))
    const saved = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })
    const mealId: string = saved.body.meals[0].id
    const labelChecks = async () => {
      const { body } = await plansApi.shoppingList(plan.id)
      return Object.fromEntries(
        body.items.map(
          (item: { foodKey: string; labelCheckMealIds: string[] }) => [
            item.foodKey === foodKey ? 'label' : 'other',
            item.labelCheckMealIds,
          ],
        ),
      )
    }

    const confirmed = await labelChecks()
    await confirmations.remove(foodKey)
    const removed = await labelChecks()

    expect(confirmed).toEqual({ label: [], other: [] })
    expect(removed).toEqual({ label: [mealId], other: [] })
  })

  test('the shopping list keeps asking for the label when only another account confirmed it or the label expired', async () => {
    const {
      plansApi,
      prisma,
      user,
      confirmations,
      otherConfirmations,
      recipe,
      foodKey,
      plan,
    } = await world()
    await confirmations.confirm(confirmationBody(foodKey))
    const saved = await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })
    const mealId: string = saved.body.meals[0].id
    const labelCheckOf = async () => {
      const { body } = await plansApi.shoppingList(plan.id)
      const item = body.items.find(
        (candidate: { foodKey: string }) => candidate.foodKey === foodKey,
      )
      return item.labelCheckMealIds
    }
    await confirmations.remove(foodKey)
    await otherConfirmations.confirm(confirmationBody(foodKey))

    const otherAccountOnly = await labelCheckOf()
    await confirmations.confirm(confirmationBody(foodKey))
    await prisma.productConfirmation.updateMany({
      where: { accountId: user.accountId },
      data: {
        confirmedAt: new Date(
          Date.now() -
            PRODUCT_CONFIRMATION_VALID_DAYS * MILLISECONDS_PER_DAY -
            1_000,
        ),
      },
    })
    const expired = await labelCheckOf()

    expect(otherAccountOnly).toEqual([mealId])
    expect(expired).toEqual([mealId])
  })

  test('the shopping list asks for no label when nobody in the plan has a restriction', async () => {
    const { plansApi, recipe, plan } = await world({
      allergies: noAllergies,
    })
    await plansApi.selectCandidate(plan.id, {
      revision: 1,
      ...SLOT,
      candidateId: recipe.id,
    })

    const { body } = await plansApi.shoppingList(plan.id)

    expect(
      body.items.map(
        ({ labelCheckMealIds }: { labelCheckMealIds: string[] }) =>
          labelCheckMealIds,
      ),
    ).toEqual([[], []])
  })
})
