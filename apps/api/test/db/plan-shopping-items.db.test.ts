import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import { createPlan, createReadyPerson } from '../support/plan-api.js'
import { archivePlan } from '../support/plan-fixtures.js'
import { shoppingWorld } from '../support/shopping-world.js'

const TOWELS = {
  name: 'Paper towels',
  quantity: '2 packs',
  collected: false,
  revision: null,
} as const

async function listedItems({
  plansApi,
  plan,
}: Awaited<ReturnType<typeof shoppingWorld>>) {
  const list = await plansApi.shoppingList(plan.id)
  return list.body.manualItems
}

describe('PUT /plans/:id/shopping-items/:itemId', () => {
  test('adds an own item with the id the app chose and lists it', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()

    const response = await context.plansApi.putShoppingItem(
      context.plan.id,
      itemId,
      TOWELS,
    )

    expect(response.status).toBe(200)
    expect(response.body).toEqual({
      id: itemId,
      name: 'Paper towels',
      quantity: '2 packs',
      collected: false,
      revision: 1,
      createdAt: expect.any(String),
    })
    expect(await listedItems(context)).toEqual([response.body])
  })

  test('adds nothing twice when the same request is repeated', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()
    await context.plansApi.putShoppingItem(context.plan.id, itemId, TOWELS)

    const repeated = await context.plansApi.putShoppingItem(
      context.plan.id,
      itemId,
      TOWELS,
    )

    expect(repeated.status).toBe(409)
    expect(repeated.body).toMatchObject({
      code: 'SHOPPING_ITEM_CONFLICT',
      details: { item: expect.objectContaining({ id: itemId, revision: 1 }) },
    })
    expect(await listedItems(context)).toHaveLength(1)
  })

  test('changes the item at its revision and keeps the first collected time', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()
    const { plansApi, plan } = context
    await plansApi.putShoppingItem(plan.id, itemId, TOWELS)
    await plansApi.putShoppingItem(plan.id, itemId, {
      ...TOWELS,
      collected: true,
      revision: 1,
    })
    const collectedAt = async () =>
      (
        await context.prisma.shoppingManualItem.findUniqueOrThrow({
          where: { planId_id: { planId: plan.id, id: itemId } },
        })
      ).collectedAt

    const first = await collectedAt()
    const renamed = await plansApi.putShoppingItem(plan.id, itemId, {
      name: 'Kitchen towels',
      quantity: null,
      collected: true,
      revision: 2,
    })

    expect(renamed.body).toMatchObject({
      name: 'Kitchen towels',
      quantity: null,
      collected: true,
      revision: 3,
    })
    expect(first).not.toBeNull()
    expect(await collectedAt()).toEqual(first)
  })

  test('refuses a stale revision and an item someone removed', async () => {
    const context = await shoppingWorld()
    const { plansApi, plan } = context
    const itemId = randomUUID()
    await plansApi.putShoppingItem(plan.id, itemId, TOWELS)

    const stale = await plansApi.putShoppingItem(plan.id, itemId, {
      ...TOWELS,
      revision: 4,
    })
    const missing = await plansApi.putShoppingItem(plan.id, randomUUID(), {
      ...TOWELS,
      revision: 1,
    })

    expect(stale.status).toBe(409)
    expect(stale.body.details.item.revision).toBe(1)
    expect(missing.status).toBe(409)
    expect(missing.body.details).toEqual({ item: null })
  })

  test('holds at most 100 own items in a plan', async () => {
    const context = await shoppingWorld()
    await context.prisma.shoppingManualItem.createMany({
      data: Array.from({ length: 100 }, (_, index) => ({
        planId: context.plan.id,
        accountId: context.user.accountId,
        id: randomUUID(),
        name: `Item ${index}`,
      })),
    })

    const response = await context.plansApi.putShoppingItem(
      context.plan.id,
      randomUUID(),
      TOWELS,
    )

    expect(response.status).toBe(409)
    expect(response.body).toMatchObject({
      code: 'SHOPPING_ITEM_LIMIT_REACHED',
      details: { limit: 100 },
    })
  })

  test.each([
    ['an empty name', { name: '   ' }],
    ['a name over 80 characters', { name: 'a'.repeat(81) }],
    ['an empty quantity', { quantity: ' ' }],
    ['a quantity over 40 characters', { quantity: 'a'.repeat(41) }],
    ['a missing collected flag', { collected: undefined }],
    ['an extra field', { grams: 200 }],
  ])('refuses %s', async (_name, change) => {
    const context = await shoppingWorld()

    const response = await context.plansApi.putShoppingItem(
      context.plan.id,
      randomUUID(),
      { ...TOWELS, ...change },
    )

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('lets another account use the same item id in its own plan', async () => {
    const context = await shoppingWorld()
    const otherPersonId = await createReadyPerson(context.otherPeopleApi)
    const otherPlan = await createPlan(context.otherPlansApi, [otherPersonId], {
      mealTypes: ['SNACK'],
    })
    const itemId = randomUUID()
    await context.plansApi.putShoppingItem(context.plan.id, itemId, TOWELS)

    const response = await context.otherPlansApi.putShoppingItem(
      otherPlan.id,
      itemId,
      { ...TOWELS, name: 'Coffee filters' },
    )

    expect(response.status).toBe(200)
    expect(await listedItems(context)).toEqual([
      expect.objectContaining({ id: itemId, name: 'Paper towels' }),
    ])
  })

  test('answers 404 for a malformed item id', async () => {
    const context = await shoppingWorld()

    const response = await context.plansApi.putShoppingItem(
      context.plan.id,
      'towels',
      TOWELS,
    )

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('SHOPPING_ITEM_NOT_FOUND')
  })

  test('refuses an item in an archived plan', async () => {
    const context = await shoppingWorld()
    await archivePlan(context.prisma, context.plan.id)

    const response = await context.plansApi.putShoppingItem(
      context.plan.id,
      randomUUID(),
      TOWELS,
    )

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('PLAN_ARCHIVED')
  })

  test('answers 404 for the plan of another account and 401 without a token', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()

    const other = await context.otherPlansApi.putShoppingItem(
      context.plan.id,
      itemId,
      TOWELS,
    )
    const anonymous = await request(context.server)
      .put(`/api/v1/plans/${context.plan.id}/shopping-items/${itemId}`)
      .send(TOWELS)

    expect(other.status).toBe(404)
    expect(other.body.code).toBe('PLAN_NOT_FOUND')
    expect(anonymous.status).toBe(401)
    expect(await listedItems(context)).toEqual([])
  })
})

describe('DELETE /plans/:id/shopping-items/:itemId', () => {
  test('removes the item at its revision and answers 204 again when it is gone', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()
    await context.plansApi.putShoppingItem(context.plan.id, itemId, TOWELS)

    const removed = await context.plansApi.deleteShoppingItem(
      context.plan.id,
      itemId,
      '?revision=1',
    )
    const again = await context.plansApi.deleteShoppingItem(
      context.plan.id,
      itemId,
      '?revision=1',
    )

    expect(removed.status).toBe(204)
    expect(again.status).toBe(204)
    expect(await listedItems(context)).toEqual([])
  })

  test('keeps an item that changed since it was read', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()
    await context.plansApi.putShoppingItem(context.plan.id, itemId, TOWELS)

    const response = await context.plansApi.deleteShoppingItem(
      context.plan.id,
      itemId,
      '?revision=2',
    )

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('SHOPPING_ITEM_CONFLICT')
    expect(await listedItems(context)).toHaveLength(1)
  })

  test('refuses to remove an item in an archived plan', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()
    await context.plansApi.putShoppingItem(context.plan.id, itemId, TOWELS)
    await archivePlan(context.prisma, context.plan.id)

    const response = await context.plansApi.deleteShoppingItem(
      context.plan.id,
      itemId,
      '?revision=1',
    )

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('PLAN_ARCHIVED')
  })

  test('answers 404 for the plan of another account', async () => {
    const context = await shoppingWorld()
    const itemId = randomUUID()
    await context.plansApi.putShoppingItem(context.plan.id, itemId, TOWELS)

    const response = await context.otherPlansApi.deleteShoppingItem(
      context.plan.id,
      itemId,
      '?revision=1',
    )

    expect(response.status).toBe(404)
    expect(await listedItems(context)).toHaveLength(1)
  })
})
