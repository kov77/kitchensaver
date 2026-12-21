import { randomBytes } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import {
  approveRecipe,
  describeRecipe,
  listRecipes,
  publishRecipe,
} from '../../src/catalog/catalog-review.js'
import { loadFoodRecords } from '../../src/catalog/food-dataset.js'
import { importFoods } from '../../src/catalog/food-import.js'
import type { FoodRecord } from '../../src/catalog/food-record.schema.js'
import { loadRecipeRecords } from '../../src/catalog/recipe-dataset.js'
import { importRecipes } from '../../src/catalog/recipe-import.js'
import type { RecipeRecord } from '../../src/catalog/recipe-record.schema.js'
import { createCatalogClient } from '../support/catalog.js'

const foodRecords = loadFoodRecords(
  new URL('../../../../data/foods/foods.json', import.meta.url),
)
const committedRecipes = loadRecipeRecords(
  new URL('../fixtures/catalog-recipes/', import.meta.url).pathname,
)

async function importedWorld(
  committedSlug = 'spinach-cheddar-omelet',
  withSwap = false,
) {
  const omelet = committedRecipes.find(({ slug }) => slug === committedSlug)
  if (!omelet) throw new Error(`The recipe ${committedSlug} is missing`)
  const prisma = createCatalogClient()
  const tag = randomBytes(4).toString('hex')
  const foods = foodRecords.map((food) => ({
    ...food,
    key: `${food.key}-${tag}`,
  }))
  const recipe: RecipeRecord = {
    ...structuredClone(omelet),
    slug: `${omelet.slug}-${tag}`,
    swaps: withSwap
      ? [
          {
            ingredientId: 'cheddar',
            to: { key: `food:jack-cheese-${tag}`, revision: 1 },
            ratio: 1,
          },
        ]
      : [],
    ingredients: omelet.ingredients.map((ingredient) => ({
      ...ingredient,
      food: { ...ingredient.food, key: `${ingredient.food.key}-${tag}` },
    })),
  }
  const byKey = new Map<string, FoodRecord>(
    foods.map((food) => [food.key, food]),
  )
  await importFoods(prisma, foods)
  await importRecipes(prisma, [recipe], byKey)
  const target = { slug: recipe.slug, version: recipe.version }
  const stored = await prisma.recipeVersion.findFirstOrThrow({
    where: { version: recipe.version, recipe: { slug: recipe.slug } },
  })
  const inputHashPrefix = (stored.inputHash ?? '').slice(0, 12)
  return { prisma, recipe, byKey, target, inputHashPrefix, stored }
}

describe('reviewing a draft recipe', () => {
  test('approving moves the recipe and its draft foods to REVIEWED', async () => {
    const { prisma, target, inputHashPrefix, recipe } = await importedWorld()

    const result = await approveRecipe(prisma, {
      ...target,
      reviewer: 'Founder',
      inputHashPrefix,
    })

    const stored = await prisma.recipeVersion.findFirstOrThrow({
      where: { version: target.version, recipe: { slug: target.slug } },
      include: { ingredients: { include: { foodItem: true } } },
    })
    expect(stored.status).toBe('REVIEWED')
    expect(stored.reviewedBy).toBe('Founder')
    expect(stored.reviewedAt).not.toBeNull()
    expect(result.foodsReviewed).toHaveLength(recipe.ingredients.length)
    expect(
      stored.ingredients.every(
        ({ foodItem }) =>
          foodItem.status === 'REVIEWED' && foodItem.reviewedBy === 'Founder',
      ),
    ).toBe(true)
  })

  test.each([
    ['a hash of another version', 'a'.repeat(12)],
    ['a hash that is too short', ''],
  ])('refuses %s', async (_name, wrongPrefix) => {
    const { prisma, target, stored } = await importedWorld()
    const prefix =
      wrongPrefix === '' ? (stored.inputHash ?? '').slice(0, 11) : wrongPrefix

    await expect(
      approveRecipe(prisma, {
        ...target,
        reviewer: 'Founder',
        inputHashPrefix: prefix,
      }),
    ).rejects.toThrow('input hash')

    const after = await prisma.recipeVersion.findUniqueOrThrow({
      where: { id: stored.id },
    })
    expect(after.status).toBe('DRAFT')
  })

  test('refuses a version that has blockers', async () => {
    const { prisma, target, inputHashPrefix, stored } = await importedWorld()
    await prisma.recipeBlocker.create({
      data: {
        recipeVersionId: stored.id,
        code: 'STRUCTURE_INVALID',
        details: {},
      },
    })

    await expect(
      approveRecipe(prisma, {
        ...target,
        reviewer: 'Founder',
        inputHashPrefix,
      }),
    ).rejects.toThrow('blockers')
  })

  test('refuses a version that was already approved', async () => {
    const { prisma, target, inputHashPrefix } = await importedWorld()
    const request = { ...target, reviewer: 'Founder', inputHashPrefix }
    await approveRecipe(prisma, request)

    await expect(approveRecipe(prisma, request)).rejects.toThrow('not DRAFT')
  })

  test('refuses an unknown recipe', async () => {
    const { prisma, inputHashPrefix } = await importedWorld()

    await expect(
      approveRecipe(prisma, {
        slug: 'no-such-recipe',
        version: 1,
        reviewer: 'Founder',
        inputHashPrefix,
      }),
    ).rejects.toThrow('not found')
  })
})

describe('foods that come with the recipe', () => {
  test('reviews a swap target together with the recipe', async () => {
    const { prisma, target, inputHashPrefix, recipe } = await importedWorld(
      'spinach-cheddar-omelet',
      true,
    )
    const swapTarget = recipe.swaps[0]?.to
    if (!swapTarget) throw new Error('The swap is missing')

    const result = await approveRecipe(prisma, {
      ...target,
      reviewer: 'Founder',
      inputHashPrefix,
    })

    const food = await prisma.foodItem.findUniqueOrThrow({
      where: {
        foodKey_revision: {
          foodKey: swapTarget.key,
          revision: swapTarget.revision,
        },
      },
    })
    expect(food.status).toBe('REVIEWED')
    expect(result.foodsReviewed).toContain(`${swapTarget.key}#1`)
  })

  test('shows the swap target with its flags', async () => {
    const { prisma, target } = await importedWorld(
      'spinach-cheddar-omelet',
      true,
    )

    const text = (await describeRecipe(prisma, target)).join('\n')

    expect(text).toContain('swaps:\n  to food:jack-cheese-')
  })

  test('refuses a retired food and leaves everything as it was', async () => {
    const { prisma, target, inputHashPrefix, recipe } = await importedWorld()
    const { key, revision } = recipe.ingredients[0]?.food ?? {
      key: '',
      revision: 0,
    }
    const moment = new Date()
    await prisma.foodItem.update({
      where: { foodKey_revision: { foodKey: key, revision } },
      data: { status: 'REVIEWED', reviewedBy: 'Founder', reviewedAt: moment },
    })
    await prisma.foodItem.update({
      where: { foodKey_revision: { foodKey: key, revision } },
      data: {
        status: 'RETIRED',
        retiredAt: moment,
        retiredReason: 'QUALITY',
      },
    })

    await expect(
      approveRecipe(prisma, {
        ...target,
        reviewer: 'Founder',
        inputHashPrefix,
      }),
    ).rejects.toThrow('is RETIRED')

    const stored = await prisma.recipeVersion.findFirstOrThrow({
      where: { version: target.version, recipe: { slug: target.slug } },
      include: { ingredients: { include: { foodItem: true } } },
    })
    expect(stored.status).toBe('DRAFT')
    expect(
      stored.ingredients.filter(({ foodItem }) => foodItem.status === 'DRAFT'),
    ).not.toHaveLength(0)
  })
})

describe('publishing a reviewed recipe', () => {
  test('refuses a draft', async () => {
    const { prisma, target, inputHashPrefix } = await importedWorld()

    await expect(
      publishRecipe(prisma, { ...target, inputHashPrefix }),
    ).rejects.toThrow('not REVIEWED')
  })

  test('refuses a wrong hash', async () => {
    const { prisma, target, inputHashPrefix } = await importedWorld()
    await approveRecipe(prisma, {
      ...target,
      reviewer: 'Founder',
      inputHashPrefix,
    })

    await expect(
      publishRecipe(prisma, { ...target, inputHashPrefix: 'b'.repeat(12) }),
    ).rejects.toThrow('input hash')
  })

  test('publishes a reviewed version', async () => {
    const { prisma, target, inputHashPrefix } = await importedWorld()
    await approveRecipe(prisma, {
      ...target,
      reviewer: 'Founder',
      inputHashPrefix,
    })

    const result = await publishRecipe(prisma, { ...target, inputHashPrefix })

    const stored = await prisma.recipeVersion.findFirstOrThrow({
      where: { version: target.version, recipe: { slug: target.slug } },
    })
    expect(stored.status).toBe('PUBLISHED')
    expect(result.retiredVersions).toEqual([])
  })

  test('retires the previously published version of the same recipe', async () => {
    const { prisma, recipe, byKey, target, inputHashPrefix } =
      await importedWorld()
    await approveRecipe(prisma, {
      ...target,
      reviewer: 'Founder',
      inputHashPrefix,
    })
    await publishRecipe(prisma, { ...target, inputHashPrefix })
    const next: RecipeRecord = {
      ...structuredClone(recipe),
      version: 2,
      summary: { en: `${recipe.summary.en} Updated.` },
    }
    await importRecipes(prisma, [next], byKey)
    const second = await prisma.recipeVersion.findFirstOrThrow({
      where: { version: 2, recipe: { slug: recipe.slug } },
    })
    const secondPrefix = (second.inputHash ?? '').slice(0, 12)
    const secondTarget = { slug: recipe.slug, version: 2 }
    await approveRecipe(prisma, {
      ...secondTarget,
      reviewer: 'Founder',
      inputHashPrefix: secondPrefix,
    })

    const result = await publishRecipe(prisma, {
      ...secondTarget,
      inputHashPrefix: secondPrefix,
    })

    const versions = await prisma.recipeVersion.findMany({
      where: { recipe: { slug: recipe.slug } },
      orderBy: { version: 'asc' },
    })
    expect(versions.map(({ status }) => status)).toEqual([
      'RETIRED',
      'PUBLISHED',
    ])
    expect(versions[0]?.retiredReason).toBe('SUPERSEDED')
    expect(result.retiredVersions).toEqual([1])
  })
})

describe('showing recipes', () => {
  test('lists the version with its status and blocker count', async () => {
    const { prisma, target } = await importedWorld()

    const rows = await listRecipes(prisma)

    expect(rows).toContainEqual({
      slug: target.slug,
      version: target.version,
      status: 'DRAFT',
      blockers: 0,
    })
  })

  test('describes the dish with the facts the reviewer needs', async () => {
    const { prisma, target, stored } = await importedWorld()

    const text = (await describeRecipe(prisma, target)).join('\n')

    expect(text).toContain(stored.inputHash)
    expect(text).toContain('per serving:')
    expect(text).toContain('contains: EGG, MILK')
    expect(text).toContain('EGGS: 160 F')
    expect(text).toContain('blockers: none')
  })

  test('marks foods whose composition is unknown', async () => {
    const { prisma, target } = await importedWorld('black-bean-quesadillas')

    const text = (await describeRecipe(prisma, target)).join('\n')

    expect(text).toContain('ALLERGENS UNKNOWN')
  })
})
