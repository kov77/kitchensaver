import { randomUUID } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import type { Prisma, PrismaClient } from '../../src/generated/prisma/client.js'
import { createCatalogClient, createFoodItem } from '../support/catalog.js'
import { createAccount, createPlan, moveTo } from '../support/plan-fixtures.js'

async function world() {
  const prisma = createCatalogClient()
  const account = await createAccount(prisma)
  const plan = await createPlan(prisma, account.id)
  const { foodKey } = await createFoodItem(prisma)
  return { prisma, account, plan, foodKey }
}

function addMark(
  prisma: PrismaClient,
  overrides: Pick<
    Prisma.ShoppingMarkUncheckedCreateInput,
    'planId' | 'accountId' | 'foodKey'
  > &
    Partial<Prisma.ShoppingMarkUncheckedCreateInput>,
) {
  return prisma.shoppingMark.create({
    data: {
      form: 'RAW',
      state: 'COLLECTED',
      requiredG: 200,
      optionalG: 0,
      ...overrides,
    },
  })
}

function addItem(
  prisma: PrismaClient,
  overrides: Pick<
    Prisma.ShoppingManualItemUncheckedCreateInput,
    'planId' | 'accountId'
  > &
    Partial<Prisma.ShoppingManualItemUncheckedCreateInput>,
) {
  return prisma.shoppingManualItem.create({
    data: { id: randomUUID(), name: 'Paper towels', ...overrides },
  })
}

describe('a shopping mark', () => {
  test('keeps the amount it was made for, one per food and form', async () => {
    const { prisma, account, plan, foodKey } = await world()
    const ids = { planId: plan.id, accountId: account.id, foodKey }

    const mark = await addMark(prisma, ids)

    expect(mark).toMatchObject({ state: 'COLLECTED', revision: 1 })
    expect(mark.requiredG.toNumber()).toBe(200)
    await expect(addMark(prisma, ids)).rejects.toMatchObject({
      code: 'P2002',
    })
    await expect(
      addMark(prisma, { ...ids, form: 'COOKED' }),
    ).resolves.toMatchObject({ form: 'COOKED' })
  })

  test.each([
    ['a negative required amount', { requiredG: -0.1 }],
    ['a negative optional amount', { optionalG: -0.1 }],
    ['an amount above the limit', { requiredG: 10_000_000.1 }],
    ['a revision below one', { revision: 0 }],
  ])('refuses %s', async (_name, overrides) => {
    const { prisma, account, plan, foodKey } = await world()

    await expect(
      addMark(prisma, {
        planId: plan.id,
        accountId: account.id,
        foodKey,
        ...overrides,
      }),
    ).rejects.toThrow()
  })

  test('belongs to the account of its plan', async () => {
    const { prisma, plan, foodKey } = await world()
    const other = await createAccount(prisma)

    await expect(
      addMark(prisma, { planId: plan.id, accountId: other.id, foodKey }),
    ).rejects.toMatchObject({ code: 'P2003' })
  })

  test('cannot change its food, form or plan', async () => {
    const { prisma, account, plan, foodKey } = await world()
    const mark = await addMark(prisma, {
      planId: plan.id,
      accountId: account.id,
      foodKey,
    })
    const where = {
      planId_foodKey_form: { planId: plan.id, foodKey, form: mark.form },
    }

    await expect(
      prisma.shoppingMark.update({ where, data: { form: 'COOKED' } }),
    ).rejects.toThrow(/identity of a shopping mark/)
  })

  test('cannot be added to or changed in an archived plan', async () => {
    const { prisma, account, plan, foodKey } = await world()
    const mark = await addMark(prisma, {
      planId: plan.id,
      accountId: account.id,
      foodKey,
    })
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await expect(
      prisma.shoppingMark.update({
        where: {
          planId_foodKey_form: { planId: plan.id, foodKey, form: mark.form },
        },
        data: { state: 'ALREADY_HAVE' },
      }),
    ).rejects.toThrow(/archived meal plan/)
  })

  test('goes away with its plan', async () => {
    const { prisma, account, plan, foodKey } = await world()
    await addMark(prisma, { planId: plan.id, accountId: account.id, foodKey })

    await prisma.mealPlan.delete({ where: { id: plan.id } })

    expect(
      await prisma.shoppingMark.count({ where: { planId: plan.id } }),
    ).toBe(0)
  })
})

describe('a manual shopping item', () => {
  test('is stored with an optional quantity and starts not collected', async () => {
    const { prisma, account, plan } = await world()

    const item = await addItem(prisma, {
      planId: plan.id,
      accountId: account.id,
      quantity: '2 packs',
    })

    expect(item).toMatchObject({
      name: 'Paper towels',
      quantity: '2 packs',
      collectedAt: null,
      revision: 1,
    })
  })

  test('may reuse an id in another plan', async () => {
    const { prisma, account, plan } = await world()
    const otherPlan = await createPlan(prisma, account.id)
    const id = randomUUID()

    await addItem(prisma, { planId: plan.id, accountId: account.id, id })

    await expect(
      addItem(prisma, { planId: otherPlan.id, accountId: account.id, id }),
    ).resolves.toBeDefined()
  })

  test.each([
    ['an empty name', { name: '  ' }],
    ['a name over 80 characters', { name: 'a'.repeat(81) }],
    ['an empty quantity', { quantity: ' ' }],
    ['a quantity over 40 characters', { quantity: 'a'.repeat(41) }],
  ])('refuses %s', async (_name, overrides) => {
    const { prisma, account, plan } = await world()

    await expect(
      addItem(prisma, { planId: plan.id, accountId: account.id, ...overrides }),
    ).rejects.toThrow()
  })

  test('belongs to the account of its plan', async () => {
    const { prisma, plan } = await world()
    const other = await createAccount(prisma)

    await expect(
      addItem(prisma, { planId: plan.id, accountId: other.id }),
    ).rejects.toMatchObject({ code: 'P2003' })
  })

  test('cannot be added to an archived plan and goes away with its plan', async () => {
    const { prisma, account, plan } = await world()
    await addItem(prisma, { planId: plan.id, accountId: account.id })
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await expect(
      addItem(prisma, { planId: plan.id, accountId: account.id }),
    ).rejects.toThrow(/archived meal plan/)
    await prisma.mealPlan.delete({ where: { id: plan.id } })
    expect(
      await prisma.shoppingManualItem.count({ where: { planId: plan.id } }),
    ).toBe(0)
  })
})
