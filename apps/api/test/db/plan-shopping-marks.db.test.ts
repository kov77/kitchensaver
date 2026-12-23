import request from 'supertest'
import { describe, expect, test } from 'vitest'

import { archivePlan } from '../support/plan-fixtures.js'
import {
  chooseDish,
  FIRST_DAY,
  ingredient,
  type ShoppingWorld,
  shoppingWorld,
} from '../support/shopping-world.js'

const COLLECTED = { state: 'COLLECTED', optionalG: 0 } as const

async function riceWorld() {
  const context = await shoppingWorld()
  const rice = ingredient('rice', 200)
  const recipe = await context.dish({ ingredients: [rice] })
  await chooseDish(context, context.plan.id, 1, FIRST_DAY, recipe.id)
  const list = await context.plansApi.shoppingList(context.plan.id)
  const [item] = list.body.items
  return { ...context, item, key: { foodKey: item.foodKey, form: item.form } }
}

async function markOf({ plansApi, plan }: ShoppingWorld, foodKey: string) {
  const list = await plansApi.shoppingList(plan.id)
  return list.body.items.find(
    (item: { foodKey: string }) => item.foodKey === foodKey,
  )?.mark
}

describe('PUT /plans/:id/shopping-marks/:foodKey/:form', () => {
  test('marks a food with the amount the list showed and leaves the plan revision alone', async () => {
    const context = await riceWorld()
    const { plansApi, plan, key } = context

    const response = await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      ...key,
      state: 'COLLECTED',
      requiredG: 100,
      revision: 1,
    })
    const list = await plansApi.shoppingList(plan.id)
    expect(list.body.revision).toBe(2)
    expect(list.body.items[0].mark).toMatchObject({
      state: 'COLLECTED',
      moreRequiredG: 0,
    })
  })

  test('asks to check the rest when the plan needs more than was marked', async () => {
    const context = await riceWorld()
    await context.plansApi.putShoppingMark(context.plan.id, context.key, {
      ...COLLECTED,
      requiredG: 60,
      revision: null,
    })

    expect(await markOf(context, context.key.foodKey)).toMatchObject({
      requiredG: 60,
      moreRequiredG: 40,
    })
  })

  test('confirms the new amount at the current revision', async () => {
    const context = await riceWorld()
    const { plansApi, plan, key } = context
    await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 60,
      revision: null,
    })

    const response = await plansApi.putShoppingMark(plan.id, key, {
      state: 'ALREADY_HAVE',
      requiredG: 100,
      optionalG: 0,
      revision: 1,
    })

    expect(response.body).toMatchObject({ state: 'ALREADY_HAVE', revision: 2 })
    expect(await markOf(context, key.foodKey)).toMatchObject({
      state: 'ALREADY_HAVE',
      moreRequiredG: 0,
    })
  })

  test('does not overwrite a newer mark from another device', async () => {
    const { plansApi, plan, key } = await riceWorld()
    const first = { ...COLLECTED, requiredG: 100, revision: null }
    await plansApi.putShoppingMark(plan.id, key, first)

    const created = await plansApi.putShoppingMark(plan.id, key, first)
    const stale = await plansApi.putShoppingMark(plan.id, key, {
      ...first,
      revision: 7,
    })

    for (const response of [created, stale]) {
      expect(response.status).toBe(409)
      expect(response.body).toMatchObject({
        code: 'SHOPPING_MARK_CONFLICT',
        details: { mark: expect.objectContaining({ revision: 1 }) },
      })
    }
  })

  test('refuses to change a mark that someone removed meanwhile', async () => {
    const { plansApi, plan, key } = await riceWorld()

    const response = await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: 1,
    })

    expect(response.status).toBe(409)
    expect(response.body.details).toEqual({ mark: null })
  })

  test('keeps the mark of a food that left the list and shows it when the food comes back', async () => {
    const context = await riceWorld()
    const { plansApi, plan, key, prisma } = context
    const marked = await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })
    const rice = await prisma.planMeal.findFirstOrThrow({
      where: { planId: plan.id },
    })
    const beans = await context.dish({
      ingredients: [ingredient('beans', 80)],
    })

    await chooseDish(context, plan.id, 2, FIRST_DAY, beans.id)
    const whileGone = await markOf(context, key.foodKey)
    await chooseDish(context, plan.id, 3, FIRST_DAY, rice.recipeVersionId)

    expect(marked.status).toBe(200)
    expect(whileGone).toBeUndefined()
    expect(
      await prisma.shoppingMark.count({ where: { planId: plan.id } }),
    ).toBe(1)
    expect(await markOf(context, key.foodKey)).toMatchObject({
      requiredG: 100,
      revision: 1,
    })
  })

  test('stores grams to a tenth', async () => {
    const context = await riceWorld()

    const response = await context.plansApi.putShoppingMark(
      context.plan.id,
      context.key,
      { ...COLLECTED, requiredG: 99.96, revision: null },
    )

    expect(response.body.requiredG).toBe(100)
  })

  test.each([
    ['an unknown food', { foodKey: 'food:no-such-food', form: 'RAW' }],
    ['a malformed key', { foodKey: 'rice', form: 'RAW' }],
    ['an unknown form', { foodKey: 'food:rice', form: 'BOILED' }],
  ])('answers 404 for %s', async (_name, key) => {
    const { plansApi, plan } = await riceWorld()

    const response = await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('FOOD_NOT_FOUND')
  })

  test.each([
    ['negative grams', { requiredG: -1 }],
    ['grams above the limit', { requiredG: 10_000_001 }],
    ['an unknown state', { state: 'BOUGHT' }],
    ['a revision of zero', { revision: 0 }],
    ['an extra field', { note: 'later' }],
  ])('refuses %s', async (_name, change) => {
    const { plansApi, plan, key } = await riceWorld()

    const response = await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
      ...change,
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('refuses a mark in an archived plan', async () => {
    const { plansApi, plan, key, prisma } = await riceWorld()
    await archivePlan(prisma, plan.id)

    const response = await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('PLAN_ARCHIVED')
  })

  test('answers 404 for the plan of another account and 401 without a token', async () => {
    const { otherPlansApi, server, prisma, plan, key } = await riceWorld()
    const body = { ...COLLECTED, requiredG: 100, revision: null }

    const other = await otherPlansApi.putShoppingMark(plan.id, key, body)
    const anonymous = await request(server)
      .put(`/api/v1/plans/${plan.id}/shopping-marks/${key.foodKey}/${key.form}`)
      .send(body)

    expect(other.status).toBe(404)
    expect(other.body.code).toBe('PLAN_NOT_FOUND')
    expect(anonymous.status).toBe(401)
    expect(
      await prisma.shoppingMark.count({ where: { planId: plan.id } }),
    ).toBe(0)
  })
})

describe('DELETE /plans/:id/shopping-marks/:foodKey/:form', () => {
  test('removes the mark at its revision and answers 204 again when it is gone', async () => {
    const context = await riceWorld()
    const { plansApi, plan, key } = context
    await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })

    const removed = await plansApi.deleteShoppingMark(
      plan.id,
      key,
      '?revision=1',
    )
    const again = await plansApi.deleteShoppingMark(plan.id, key, '?revision=1')

    expect(removed.status).toBe(204)
    expect(again.status).toBe(204)
    expect(await markOf(context, key.foodKey)).toBeNull()
  })

  test('keeps a mark that changed since it was read', async () => {
    const context = await riceWorld()
    const { plansApi, plan, key } = context
    await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })

    const response = await plansApi.deleteShoppingMark(
      plan.id,
      key,
      '?revision=3',
    )

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('SHOPPING_MARK_CONFLICT')
    expect(await markOf(context, key.foodKey)).toMatchObject({ revision: 1 })
  })

  test('refuses to remove a mark in an archived plan', async () => {
    const context = await riceWorld()
    const { plansApi, plan, key, prisma } = context
    await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })
    await archivePlan(prisma, plan.id)

    const response = await plansApi.deleteShoppingMark(
      plan.id,
      key,
      '?revision=1',
    )

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('PLAN_ARCHIVED')
  })

  test('needs the revision', async () => {
    const { plansApi, plan, key } = await riceWorld()

    const response = await plansApi.deleteShoppingMark(plan.id, key)

    expect(response.status).toBe(422)
  })

  test('answers 404 for the plan of another account', async () => {
    const { otherPlansApi, plan, key } = await riceWorld()

    const response = await otherPlansApi.deleteShoppingMark(
      plan.id,
      key,
      '?revision=1',
    )

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('PLAN_NOT_FOUND')
  })
})

describe('DELETE /plans/:id with shopping marks', () => {
  test('deletes the marks with the plan', async () => {
    const context = await riceWorld()
    const { plansApi, plan, key, prisma } = context
    const marked = await plansApi.putShoppingMark(plan.id, key, {
      ...COLLECTED,
      requiredG: 100,
      revision: null,
    })
    expect(marked.status).toBe(200)
    const { body: current } = await plansApi.get(plan.id)

    const response = await plansApi.remove(
      plan.id,
      `?revision=${current.revision}`,
    )

    expect(response.status).toBe(204)
    expect(
      await prisma.shoppingMark.count({ where: { planId: plan.id } }),
    ).toBe(0)
  })
})
