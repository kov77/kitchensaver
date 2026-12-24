import { randomUUID } from 'node:crypto'

import {
  MILLISECONDS_PER_DAY,
  PRODUCT_CONFIRMATION_VALID_DAYS,
} from '@kitchensaver/nutrition'
import { describe, expect, test } from 'vitest'

import {
  AllergenCode,
  type CatalogStatus,
  type PrismaClient,
} from '../../src/generated/prisma/client.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createFoodItem, reviewFood } from '../support/catalog.js'
import { createConsentedActor, createAccount } from '../support/factories.js'
import {
  confirmationBody,
  createProductConfirmationsClient,
  declarationsOf,
} from '../support/product-confirmations-client.js'
import { createTestApp } from '../support/test-app.js'
import { signTestToken } from '../support/test-auth.js'

async function setup() {
  const app = await createTestApp()
  const prisma = app.get(PrismaService)
  const server = app.getHttpServer()
  const user = await createConsentedActor(prisma)
  const otherUser = await createConsentedActor(prisma)
  return {
    prisma,
    server,
    user,
    otherUser,
    own: createProductConfirmationsClient(server, user),
    other: createProductConfirmationsClient(server, otherUser),
  }
}

async function brandDependentFood(
  prisma: PrismaClient,
  status: CatalogStatus = 'REVIEWED',
  { foodKey, revision = 1 }: { foodKey?: string; revision?: number } = {},
) {
  const food = await createFoodItem(prisma, {
    ...(foodKey ? { foodKey } : {}),
    revision,
    allergenKnowledge: 'UNKNOWN',
    allergenEvidence: null,
    unknownReason: 'BRAND_DEPENDENT',
    possibleAllergens: [{ code: 'WHEAT', basis: 'TYPICAL_FORMULATION' }],
  })
  if (status === 'DRAFT') return food
  await reviewFood(prisma, food)
  if (status === 'REVIEWED') return food
  const where = {
    foodKey_revision: { foodKey: food.foodKey, revision },
  }
  const published = await prisma.foodItem.update({
    where,
    data: { status: 'PUBLISHED' },
  })
  if (status === 'PUBLISHED') return published
  return prisma.foodItem.update({
    where,
    data: {
      status: 'RETIRED',
      retiredAt: new Date(),
      retiredReason: 'SUPERSEDED',
    },
  })
}

describe('product confirmations', () => {
  test('confirms a brand-dependent food and lists it', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma)

    const response = await own.confirm(confirmationBody(foodKey))

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      foodKey,
      foodRevision: 1,
      productName: 'Test bread',
      allergens: [],
      mayContain: [],
      ingredientsText: 'Rice flour, water, yeast, salt',
    })
    const confirmedAt = Date.parse(response.body.confirmedAt)
    expect(Date.parse(response.body.expiresAt) - confirmedAt).toBe(
      PRODUCT_CONFIRMATION_VALID_DAYS * MILLISECONDS_PER_DAY,
    )
    expect(response.body).not.toHaveProperty('barcode')
    expect((await own.list()).body.items).toEqual([response.body])
  })

  test('confirms a label without a product name', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma)
    const { productName: _productName, ...body } = confirmationBody(foodKey)

    const response = await own.confirm(body)

    expect(response.status).toBe(200)
    expect(response.body.productName).toBeNull()
  })

  test('an update without the name keeps the stored name and barcode', async () => {
    const { prisma, user, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma)
    await own.confirm(confirmationBody(foodKey, { productName: 'Old bread' }))
    await prisma.productConfirmation.update({
      where: { accountId_foodKey: { accountId: user.accountId, foodKey } },
      data: { barcode: '4006381333931' },
    })
    const { productName: _productName, ...body } = confirmationBody(foodKey, {
      ingredientsText: 'Wheat flour, water',
    })

    const response = await own.confirm(body)

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      productName: 'Old bread',
      ingredientsText: 'Wheat flour, water',
    })
    const row = await prisma.productConfirmation.findUniqueOrThrow({
      where: { accountId_foodKey: { accountId: user.accountId, foodKey } },
    })
    expect(row).toMatchObject({
      productName: 'Old bread',
      barcode: '4006381333931',
    })
  })

  test('an update with a null name clears the stored name', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma)
    await own.confirm(confirmationBody(foodKey, { productName: 'Old bread' }))

    const response = await own.confirm(
      confirmationBody(foodKey, { productName: null }),
    )

    expect(response.status).toBe(200)
    expect(response.body.productName).toBeNull()
  })

  test('stores the answers as declared and may contain allergens', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma, 'PUBLISHED')

    const response = await own.confirm(
      confirmationBody(foodKey, {
        declarations: declarationsOf({
          SOY: 'CONTAINS',
          OTHER: 'CONTAINS',
          PEANUT: 'MAY_CONTAIN',
        }),
      }),
    )

    expect(response.status).toBe(200)
    expect(response.body.allergens).toEqual(
      expect.arrayContaining(['SOY', 'OTHER']),
    )
    expect(response.body.allergens).toHaveLength(2)
    expect(response.body.mayContain).toEqual(['PEANUT'])
  })

  test('a new confirmation replaces the old one and restarts the validity', async () => {
    const { prisma, user, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma)
    const first = await own.confirm(confirmationBody(foodKey))

    const second = await own.confirm(
      confirmationBody(foodKey, {
        productName: 'Other bread',
        ingredientsText: 'Wheat flour, water',
        declarations: declarationsOf({ WHEAT: 'CONTAINS' }),
      }),
    )

    expect(second.status).toBe(200)
    expect(second.body).toMatchObject({
      productName: 'Other bread',
      allergens: ['WHEAT'],
    })
    expect(Date.parse(second.body.confirmedAt)).toBeGreaterThanOrEqual(
      Date.parse(first.body.confirmedAt),
    )
    expect(
      await prisma.productConfirmation.count({
        where: { accountId: user.accountId },
      }),
    ).toBe(1)
  })

  test('two simultaneous confirmations of one food leave one row', async () => {
    const { prisma, user, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma)

    const responses = await Promise.all([
      own.confirm(confirmationBody(foodKey, { productName: 'First' })),
      own.confirm(confirmationBody(foodKey, { productName: 'Second' })),
    ])

    expect(responses.map(({ status }) => status)).toEqual([200, 200])
    const rows = await prisma.productConfirmation.findMany({
      where: { accountId: user.accountId },
    })
    expect(rows).toHaveLength(1)
    expect(['First', 'Second']).toContain(rows[0]?.productName)
  })

  test('answers 404 FOOD_NOT_FOUND for an unknown or draft food', async () => {
    const { prisma, own } = await setup()
    const draft = await brandDependentFood(prisma, 'DRAFT')

    for (const foodKey of [`food:missing-${randomUUID()}`, draft.foodKey]) {
      const response = await own.confirm(confirmationBody(foodKey))
      expect(response.status).toBe(404)
      expect(response.body.code).toBe('FOOD_NOT_FOUND')
    }
  })

  test('answers 422 FOOD_NOT_CONFIRMABLE when the status does not depend on the brand', async () => {
    const { prisma, own } = await setup()
    const known = await createFoodItem(prisma)
    await reviewFood(prisma, known)
    const dataGap = await createFoodItem(prisma, {
      allergenKnowledge: 'UNKNOWN',
      allergenEvidence: null,
      unknownReason: 'DATA_GAP',
    })
    await reviewFood(prisma, dataGap)

    for (const { foodKey } of [known, dataGap]) {
      const response = await own.confirm(confirmationBody(foodKey))
      expect(response.status).toBe(422)
      expect(response.body.code).toBe('FOOD_NOT_CONFIRMABLE')
    }
  })

  test.each([
    ['a missing answer', { declarations: declarationsOf().slice(1) }],
    [
      'a repeated answer',
      {
        declarations: [...declarationsOf().slice(1), declarationsOf()[1]],
      },
    ],
    [
      'an unknown allergen',
      {
        declarations: [
          { allergen: 'GLUTEN', status: 'ABSENT' },
          ...declarationsOf().slice(1),
        ],
      },
    ],
    [
      'an unknown answer',
      {
        declarations: [
          { allergen: 'MILK', status: 'SAFE' },
          ...declarationsOf().slice(1),
        ],
      },
    ],
    ['an empty ingredient text', { ingredientsText: '   ' }],
    ['an ingredient text without letters', { ingredientsText: ' - . ' }],
    ['an invisible ingredient text', { ingredientsText: '\u200b\u00ad' }],
    ['a too long ingredient text', { ingredientsText: 'a'.repeat(2001) }],
    ['a NUL character in the text', { ingredientsText: 'flour\0' }],
    ['an empty product name', { productName: '' }],
    ['a too long product name', { productName: 'a'.repeat(121) }],
    ['a barcode', { barcode: '4006381333931' }],
    ['an extra field', { accountId: randomUUID() }],
    ['a malformed food key', { foodKey: 'Bread' }],
  ])('answers 422 VALIDATION_FAILED for %s', async (_name, overrides) => {
    const { prisma, own, user } = await setup()
    const { foodKey } = await brandDependentFood(prisma)

    const response = await own.confirm(confirmationBody(foodKey, overrides))

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
    expect(
      await prisma.productConfirmation.count({
        where: { accountId: user.accountId },
      }),
    ).toBe(0)
  })

  test('confirms the latest reviewed or published revision', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma, 'PUBLISHED')
    await brandDependentFood(prisma, 'REVIEWED', { foodKey, revision: 2 })
    await brandDependentFood(prisma, 'DRAFT', { foodKey, revision: 3 })

    const response = await own.confirm(confirmationBody(foodKey))

    expect(response.status).toBe(200)
    expect(response.body.foodRevision).toBe(2)
  })

  test('answers 404 FOOD_NOT_FOUND for a retired food', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma, 'RETIRED')

    const response = await own.confirm(confirmationBody(foodKey))

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('FOOD_NOT_FOUND')
  })

  test('never changes the shared food', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma, 'PUBLISHED')
    const where = { foodKey_revision: { foodKey, revision: 1 } }
    const before = await prisma.foodItem.findUniqueOrThrow({ where })

    await own.confirm(
      confirmationBody(foodKey, {
        declarations: declarationsOf({ WHEAT: 'CONTAINS' }),
      }),
    )
    await own.remove(foodKey)

    expect(await prisma.foodItem.findUniqueOrThrow({ where })).toEqual(before)
  })

  test('removing one food leaves the confirmation of another food', async () => {
    const { prisma, own } = await setup()
    const first = await brandDependentFood(prisma)
    const second = await brandDependentFood(prisma)
    await own.confirm(confirmationBody(first.foodKey))
    await own.confirm(confirmationBody(second.foodKey))

    await own.remove(first.foodKey)

    const { items } = (await own.list()).body
    expect(items.map(({ foodKey }: { foodKey: string }) => foodKey)).toEqual([
      second.foodKey,
    ])
  })

  test('removes a confirmation and repeats safely', async () => {
    const { prisma, own } = await setup()
    const { foodKey } = await brandDependentFood(prisma)
    await own.confirm(confirmationBody(foodKey))

    const first = await own.remove(foodKey)
    const second = await own.remove(foodKey)

    expect([first.status, second.status]).toEqual([204, 204])
    expect((await own.list()).body.items).toEqual([])
  })

  test('a malformed food key in the path is FOOD_NOT_FOUND', async () => {
    const { own } = await setup()

    const response = await own.remove('Bread')

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('FOOD_NOT_FOUND')
  })

  test('keeps the confirmations of accounts apart', async () => {
    const { prisma, own, other } = await setup()
    const { foodKey } = await brandDependentFood(prisma)
    await own.confirm(confirmationBody(foodKey, { productName: 'Mine' }))

    expect((await other.list()).body.items).toEqual([])
    expect((await other.remove(foodKey)).status).toBe(204)
    expect((await own.list()).body.items).toHaveLength(1)

    const otherResponse = await other.confirm(
      confirmationBody(foodKey, { productName: 'Theirs' }),
    )
    expect(otherResponse.status).toBe(200)
    expect((await own.list()).body.items[0].productName).toBe('Mine')
    expect((await other.list()).body.items[0].productName).toBe('Theirs')
  })

  test('requires a signed in account', async () => {
    const { server } = await setup()
    const anonymous = createProductConfirmationsClient(server, {
      authorization: '',
    })

    expect((await anonymous.list()).status).toBe(401)
  })

  test('answers 403 CONSENT_REQUIRED before consent is recorded', async () => {
    const { prisma, server } = await setup()
    const account = await createAccount(prisma)
    const token = await signTestToken({ subject: account.externalAuthSubject })
    const client = createProductConfirmationsClient(server, {
      authorization: `Bearer ${token}`,
    })

    const response = await client.list()

    expect(response.status).toBe(403)
    expect(response.body.code).toBe('CONSENT_REQUIRED')
  })
})

describe('database guard of product confirmations', () => {
  async function confirmationData(prisma: PrismaClient, accountId: string) {
    const food = await brandDependentFood(prisma)
    return {
      food,
      data: {
        accountId,
        foodKey: food.foodKey,
        foodRevision: 1,
        productName: 'Test bread',
        ingredientsText: 'Flour',
      },
    }
  }

  test('refuses a food that is known, a data gap, a draft or retired', async () => {
    const { prisma, user } = await setup()
    const known = await createFoodItem(prisma)
    await reviewFood(prisma, known)
    const dataGap = await createFoodItem(prisma, {
      allergenKnowledge: 'UNKNOWN',
      allergenEvidence: null,
      unknownReason: 'DATA_GAP',
    })
    await reviewFood(prisma, dataGap)
    const draft = await brandDependentFood(prisma, 'DRAFT')
    const retired = await brandDependentFood(prisma, 'RETIRED')

    for (const { foodKey } of [known, dataGap, draft, retired]) {
      await expect(
        prisma.productConfirmation.create({
          data: {
            accountId: user.accountId,
            foodKey,
            foodRevision: 1,
            productName: 'Test',
            ingredientsText: 'Flour',
          },
        }),
      ).rejects.toThrow(/needs a reviewed or published food/)
    }
  })

  test('accepts a row without a product name', async () => {
    const { prisma, user } = await setup()
    const { data } = await confirmationData(prisma, user.accountId)

    const row = await prisma.productConfirmation.create({
      data: { ...data, productName: null },
    })

    expect(row.productName).toBeNull()
  })

  test('refuses a second confirmation of one food in one account', async () => {
    const { prisma, user } = await setup()
    const { data } = await confirmationData(prisma, user.accountId)
    await prisma.productConfirmation.create({ data })

    await expect(prisma.productConfirmation.create({ data })).rejects.toThrow()
  })

  test.each([
    ['a blank name', { productName: '  ' }],
    ['a blank ingredient text', { ingredientsText: ' ' }],
    ['a bad barcode', { barcode: '12ab' }],
    [
      'an allergen in both lists',
      { allergens: [AllergenCode.MILK], mayContain: [AllergenCode.MILK] },
    ],
  ])('refuses %s with a direct write', async (_name, overrides) => {
    const { prisma, user } = await setup()
    const { data } = await confirmationData(prisma, user.accountId)

    await expect(
      prisma.productConfirmation.create({ data: { ...data, ...overrides } }),
    ).rejects.toThrow()
  })

  test('refuses to move a confirmation to another account or food', async () => {
    const { prisma, user, otherUser } = await setup()
    const { data } = await confirmationData(prisma, user.accountId)
    const row = await prisma.productConfirmation.create({ data })
    const otherFood = await brandDependentFood(prisma)

    await expect(
      prisma.productConfirmation.update({
        where: { id: row.id },
        data: { accountId: otherUser.accountId },
      }),
    ).rejects.toThrow(/identity of a product confirmation cannot change/)
    await expect(
      prisma.productConfirmation.update({
        where: { id: row.id },
        data: { foodKey: otherFood.foodKey },
      }),
    ).rejects.toThrow(/identity of a product confirmation cannot change/)
  })

  test('refuses to move a confirmation to a revision that does not qualify', async () => {
    const { prisma, user } = await setup()
    const { food, data } = await confirmationData(prisma, user.accountId)
    await brandDependentFood(prisma, 'DRAFT', {
      foodKey: food.foodKey,
      revision: 2,
    })
    const row = await prisma.productConfirmation.create({ data })

    await expect(
      prisma.productConfirmation.update({
        where: { id: row.id },
        data: { foodRevision: 2 },
      }),
    ).rejects.toThrow(/needs a reviewed or published food/)
  })

  test('deleting an account removes its confirmations', async () => {
    const { prisma, user } = await setup()
    const { data } = await confirmationData(prisma, user.accountId)
    await prisma.productConfirmation.create({ data })

    await prisma.account.delete({ where: { id: user.accountId } })

    expect(
      await prisma.productConfirmation.count({
        where: { accountId: user.accountId },
      }),
    ).toBe(0)
  })
})
