import { randomUUID } from 'node:crypto'

import { normalizeName } from '@kitchensaver/nutrition'
import { describe, expect, test } from 'vitest'

import type { PrismaClient } from '../../src/generated/prisma/client.js'
import {
  createFoodItem,
  reviewFood,
  storeCatalogImage,
} from '../support/catalog.js'
import { createConsentedActor } from '../support/factories.js'
import { publishPlanningRecipe } from '../support/planning-recipes.js'
import {
  confirmationBody,
  createProductConfirmationsClient,
} from '../support/product-confirmations-client.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createTestApp } from '../support/test-app.js'

async function setup() {
  const app = await createTestApp()
  const prisma = app.get(PrismaService)
  const user = await createConsentedActor(prisma)
  return {
    prisma,
    user,
    foods: createProductConfirmationsClient(app.getHttpServer(), user),
  }
}

async function brandDependentFood(
  prisma: PrismaClient,
  {
    foodKey,
    revision = 1,
    status = 'REVIEWED',
    withAlias = true,
  }: {
    foodKey?: string
    revision?: number
    status?: 'DRAFT' | 'REVIEWED'
    withAlias?: boolean
  } = {},
) {
  const name = `bread ${randomUUID()}`
  const food = await createFoodItem(prisma, {
    ...(foodKey ? { foodKey } : {}),
    revision,
    allergenKnowledge: 'UNKNOWN',
    allergenEvidence: null,
    unknownReason: 'BRAND_DEPENDENT',
    possibleAllergens: [{ code: 'WHEAT', basis: 'TYPICAL_FORMULATION' }],
  })
  if (withAlias) {
    await prisma.foodAlias.create({
      data: {
        foodKey: food.foodKey,
        language: 'en',
        term: name,
        normalizedKey: normalizeName(name),
      },
    })
  }
  if (status === 'REVIEWED') await reviewFood(prisma, food)
  return { name, food: { foodKey: food.foodKey, revision } }
}

function dish(
  prisma: PrismaClient,
  ...foods: { food: { foodKey: string; revision: number } }[]
) {
  return publishPlanningRecipe(prisma, {
    ingredients: foods.map(({ food }, position) => ({
      name: `item ${position} ${randomUUID()}`,
      food,
    })),
  })
}

describe('GET /product-confirmations/foods', () => {
  test('lists a brand-dependent food with its name and pictures but no catalog counts', async () => {
    const { prisma, foods } = await setup()
    const bread = await brandDependentFood(prisma)
    const sauce = await brandDependentFood(prisma)
    await dish(prisma, bread)
    await dish(prisma, bread, sauce)
    const breadImage = await storeCatalogImage(prisma, {
      foodKey: bread.food.foodKey,
      foodRevision: bread.food.revision,
    })

    const response = await foods.foods()

    expect(response.status).toBe(200)
    const byKey = new Map<string, unknown>(
      response.body.items.map((item: { foodKey: string }) => [
        item.foodKey,
        item,
      ]),
    )
    expect(byKey.get(bread.food.foodKey)).toEqual({
      foodKey: bread.food.foodKey,
      foodRevision: 1,
      name: bread.name,
      images: [breadImage],
    })
    expect(byKey.get(sauce.food.foodKey)).toEqual({
      foodKey: sauce.food.foodKey,
      foodRevision: 1,
      name: sauce.name,
      images: [],
    })
  })

  test('lists the most used food first', async () => {
    const { prisma, foods } = await setup()
    const rare = await brandDependentFood(prisma)
    const common = await brandDependentFood(prisma)
    await dish(prisma, rare)
    await dish(prisma, common)
    await dish(prisma, common)

    const keys = (await foods.foods()).body.items.map(
      ({ foodKey }: { foodKey: string }) => foodKey,
    )

    expect(keys.indexOf(common.food.foodKey)).toBeGreaterThanOrEqual(0)
    expect(keys.indexOf(common.food.foodKey)).toBeLessThan(
      keys.indexOf(rare.food.foodKey),
    )
  })

  test('leaves out a known food and a food that only a retired dish uses', async () => {
    const { prisma, foods } = await setup()
    const known = await createFoodItem(prisma)
    await reviewFood(prisma, known)
    const unused = await brandDependentFood(prisma)
    const retiredOnly = await brandDependentFood(prisma)
    await dish(prisma, {
      food: { foodKey: known.foodKey, revision: known.revision },
    })
    const retired = await dish(prisma, retiredOnly)
    await prisma.recipeVersion.update({
      where: { id: retired.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SUPERSEDED',
      },
    })

    const keys = (await foods.foods()).body.items.map(
      ({ foodKey }: { foodKey: string }) => foodKey,
    )

    expect(keys).not.toContain(known.foodKey)
    expect(keys).not.toContain(unused.food.foodKey)
    expect(keys).not.toContain(retiredOnly.food.foodKey)
  })

  test('offers the latest revision', async () => {
    const { prisma, foods } = await setup()
    const first = await brandDependentFood(prisma)
    const second = await brandDependentFood(prisma, {
      foodKey: first.food.foodKey,
      revision: 2,
    })
    await dish(prisma, first)
    await dish(prisma, second)

    const item = (await foods.foods()).body.items.find(
      ({ foodKey }: { foodKey: string }) => foodKey === first.food.foodKey,
    )

    expect(item).toMatchObject({ foodRevision: 2, name: first.name })
  })

  test('ignores a draft revision that is newer than the reviewed one', async () => {
    const { prisma, foods } = await setup()
    const first = await brandDependentFood(prisma)
    await brandDependentFood(prisma, {
      foodKey: first.food.foodKey,
      revision: 2,
      status: 'DRAFT',
    })
    await dish(prisma, first)

    const item = (await foods.foods()).body.items.find(
      ({ foodKey }: { foodKey: string }) => foodKey === first.food.foodKey,
    )

    expect(item).toMatchObject({ foodRevision: 1 })
  })

  test('names a food without an English alias by its key', async () => {
    const { prisma, foods } = await setup()
    const nameless = await brandDependentFood(prisma, { withAlias: false })
    await dish(prisma, nameless)

    const item = (await foods.foods()).body.items.find(
      ({ foodKey }: { foodKey: string }) => foodKey === nameless.food.foodKey,
    )

    expect(item).toMatchObject({ name: nameless.food.foodKey })
  })

  test('counts a dish once in the order when it holds the same food more than once', async () => {
    const { prisma, foods } = await setup()
    const repeated = await brandDependentFood(prisma)
    const common = await brandDependentFood(prisma)
    await dish(prisma, repeated, repeated, repeated)
    await dish(prisma, common)
    await dish(prisma, common)

    const keys = (await foods.foods()).body.items.map(
      ({ foodKey }: { foodKey: string }) => foodKey,
    )

    expect(keys.indexOf(common.food.foodKey)).toBeGreaterThanOrEqual(0)
    expect(keys.indexOf(common.food.foodKey)).toBeLessThan(
      keys.indexOf(repeated.food.foodKey),
    )
  })

  test('leaves out a food that only a component recipe uses', async () => {
    const { prisma, foods } = await setup()
    const bread = await brandDependentFood(prisma)
    const published = await dish(prisma, bread)
    const { recipeId } = await prisma.recipeVersion.findUniqueOrThrow({
      where: { id: published.id },
    })
    await prisma.recipe.update({
      where: { id: recipeId },
      data: { kind: 'COMPONENT' },
    })

    const keys = (await foods.foods()).body.items.map(
      ({ foodKey }: { foodKey: string }) => foodKey,
    )

    expect(keys).not.toContain(bread.food.foodKey)
  })

  test('lists only foods that POST accepts', async () => {
    const { prisma, foods } = await setup()
    const bread = await brandDependentFood(prisma)
    const sauce = await brandDependentFood(prisma)
    await dish(prisma, bread, sauce)

    const listed = (await foods.foods()).body.items.filter(
      ({ foodKey }: { foodKey: string }) =>
        [bread, sauce].some(({ food }) => food.foodKey === foodKey),
    )

    expect(listed).toHaveLength(2)
    for (const { foodKey } of listed) {
      expect((await foods.confirm(confirmationBody(foodKey))).status).toBe(200)
    }
  })

  test('leaves out a food whose latest revision is known', async () => {
    const { prisma, foods } = await setup()
    const first = await brandDependentFood(prisma)
    await dish(prisma, first)
    const known = await createFoodItem(prisma, {
      foodKey: first.food.foodKey,
      revision: 2,
    })
    await reviewFood(prisma, known)

    const keys = (await foods.foods()).body.items.map(
      ({ foodKey }: { foodKey: string }) => foodKey,
    )

    expect(keys).not.toContain(first.food.foodKey)
  })

  test('requires a signed in account', async () => {
    const app = await createTestApp()
    const anonymous = createProductConfirmationsClient(app.getHttpServer(), {
      authorization: '',
    })

    expect((await anonymous.foods()).status).toBe(401)
  })
})
