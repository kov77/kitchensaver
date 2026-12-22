import { randomBytes } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import {
  approveBatch,
  buildBatchReport,
} from '../../src/catalog/catalog-batch.js'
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

async function batchWorld(committedSlugs: readonly string[]) {
  const prisma = createCatalogClient()
  const tag = randomBytes(4).toString('hex')
  const foods = foodRecords.map((food) => ({
    ...food,
    key: `${food.key}-${tag}`,
  }))
  const recipes: RecipeRecord[] = committedSlugs.map((committedSlug) => {
    const committed = committedRecipes.find(
      ({ slug }) => slug === committedSlug,
    )
    if (!committed) throw new Error(`The recipe ${committedSlug} is missing`)
    return {
      ...structuredClone(committed),
      slug: `${tag}-${committed.slug}`,
      ingredients: committed.ingredients.map((ingredient) => ({
        ...ingredient,
        food: { ...ingredient.food, key: `${ingredient.food.key}-${tag}` },
      })),
    }
  })
  const byKey = new Map<string, FoodRecord>(
    foods.map((food) => [food.key, food]),
  )
  await importFoods(prisma, foods)
  await importRecipes(prisma, recipes, byKey)
  return { prisma, tag, recipes, byKey }
}

describe('the batch report', () => {
  test('separates clean recipes from those that need a look', async () => {
    const { prisma, tag } = await batchWorld([
      'spinach-cheddar-omelet',
      'yellow-dal-rice',
      'black-bean-quesadillas',
    ])

    const report = await buildBatchReport(prisma, { slugPrefix: tag })

    expect(report.clean.map(({ slug }) => slug)).toEqual([
      `${tag}-spinach-cheddar-omelet`,
    ])
    expect(
      Object.fromEntries(
        report.needsLook.map(({ slug, flags }) => [slug, flags]),
      ),
    ).toEqual({
      [`${tag}-black-bean-quesadillas`]: ['UNVERIFIED_COMPOSITION'],
      [`${tag}-yellow-dal-rice`]: ['ESTIMATED_FOOD'],
    })
    expect(report.batchHash).toHaveLength(16)
  })

  test('changes the batch hash when a clean recipe changes', async () => {
    const { prisma, tag, recipes, byKey } = await batchWorld([
      'spinach-cheddar-omelet',
    ])
    const before = await buildBatchReport(prisma, { slugPrefix: tag })
    const [omelet] = recipes
    if (!omelet) throw new Error('The omelet is missing')

    await importRecipes(
      prisma,
      [{ ...omelet, summary: { en: `${omelet.summary.en} Edited.` } }],
      byKey,
    )

    const after = await buildBatchReport(prisma, { slugPrefix: tag })
    expect(after.batchHash).not.toBe(before.batchHash)
  })
})

describe('approving a batch', () => {
  test('publishes the clean recipes and leaves the others as drafts', async () => {
    const { prisma, tag } = await batchWorld([
      'spinach-cheddar-omelet',
      'overnight-oats-berries',
      'yellow-dal-rice',
    ])
    const report = await buildBatchReport(prisma, { slugPrefix: tag })

    const result = await approveBatch(prisma, {
      reviewer: 'Founder',
      batchHashPrefix: report.batchHash,
      slugPrefix: tag,
    })

    const stored = await prisma.recipeVersion.findMany({
      where: { recipe: { slug: { startsWith: tag } } },
      include: { recipe: true },
    })
    expect(result.published).toHaveLength(2)
    expect(result.failed).toEqual([])
    expect(
      Object.fromEntries(
        stored.map(({ recipe, status }) => [recipe.slug, status]),
      ),
    ).toEqual({
      [`${tag}-spinach-cheddar-omelet`]: 'PUBLISHED',
      [`${tag}-overnight-oats-berries`]: 'PUBLISHED',
      [`${tag}-yellow-dal-rice`]: 'DRAFT',
    })
  })

  test('refuses a batch hash from a different report and changes nothing', async () => {
    const { prisma, tag } = await batchWorld(['spinach-cheddar-omelet'])

    await expect(
      approveBatch(prisma, {
        reviewer: 'Founder',
        batchHashPrefix: 'a'.repeat(12),
        slugPrefix: tag,
      }),
    ).rejects.toThrow('batch hash')

    const stored = await prisma.recipeVersion.findMany({
      where: { recipe: { slug: { startsWith: tag } } },
    })
    expect(stored.every(({ status }) => status === 'DRAFT')).toBe(true)
  })

  test('refuses a hash that is too short', async () => {
    const { prisma, tag } = await batchWorld(['spinach-cheddar-omelet'])
    const report = await buildBatchReport(prisma, { slugPrefix: tag })

    await expect(
      approveBatch(prisma, {
        reviewer: 'Founder',
        batchHashPrefix: report.batchHash.slice(0, 11),
        slugPrefix: tag,
      }),
    ).rejects.toThrow('batch hash')
  })

  test('refuses the hash of a report taken before a recipe changed', async () => {
    const { prisma, tag, recipes, byKey } = await batchWorld([
      'spinach-cheddar-omelet',
    ])
    const report = await buildBatchReport(prisma, { slugPrefix: tag })
    const [omelet] = recipes
    if (!omelet) throw new Error('The omelet is missing')
    await importRecipes(
      prisma,
      [{ ...omelet, summary: { en: `${omelet.summary.en} Edited.` } }],
      byKey,
    )

    await expect(
      approveBatch(prisma, {
        reviewer: 'Founder',
        batchHashPrefix: report.batchHash,
        slugPrefix: tag,
      }),
    ).rejects.toThrow('batch hash')
  })
})

describe('a batch that partly fails', () => {
  test('reports what was published and what failed', async () => {
    const { prisma, tag, recipes } = await batchWorld([
      'overnight-oats-berries',
      'spinach-cheddar-omelet',
    ])
    const report = await buildBatchReport(prisma, { slugPrefix: tag })
    const spinach = recipes
      .find(({ slug }) => slug.endsWith('spinach-cheddar-omelet'))
      ?.ingredients.find(({ id }) => id === 'spinach')
    if (!spinach) throw new Error('The spinach is missing')
    const { key, revision } = spinach.food
    const moment = new Date()
    await prisma.foodItem.update({
      where: { foodKey_revision: { foodKey: key, revision } },
      data: { status: 'REVIEWED', reviewedBy: 'Founder', reviewedAt: moment },
    })
    await prisma.foodItem.update({
      where: { foodKey_revision: { foodKey: key, revision } },
      data: { status: 'RETIRED', retiredAt: moment, retiredReason: 'QUALITY' },
    })

    const result = await approveBatch(prisma, {
      reviewer: 'Founder',
      batchHashPrefix: report.batchHash,
      slugPrefix: tag,
    })

    expect(result.published.map(({ name }) => name)).toEqual([
      `${tag}-overnight-oats-berries version 1`,
    ])
    expect(result.failed).toEqual([
      {
        name: `${tag}-spinach-cheddar-omelet version 1`,
        message: `Food ${key}#${revision} is RETIRED`,
      },
    ])
  })
})

describe('the report lists the foods the batch will review', () => {
  test('names the draft foods of the clean recipes', async () => {
    const { prisma, tag, recipes } = await batchWorld([
      'overnight-oats-berries',
    ])

    const report = await buildBatchReport(prisma, { slugPrefix: tag })

    const [oats] = recipes
    expect(report.foodsToReview).toHaveLength(oats?.ingredients.length ?? -1)
    expect(report.foodsToReview.every((food) => food.includes(tag))).toBe(true)
  })

  test('has nothing to approve when no draft is clean', async () => {
    const { prisma, tag } = await batchWorld(['yellow-dal-rice'])
    const report = await buildBatchReport(prisma, { slugPrefix: tag })

    const result = await approveBatch(prisma, {
      reviewer: 'Founder',
      batchHashPrefix: report.batchHash,
      slugPrefix: tag,
    })

    expect(result).toEqual({ published: [], failed: [] })
    expect(report.foodsToReview).toEqual([])
  })
})

describe('accepting flags for a batch', () => {
  const slugs = [
    'spinach-cheddar-omelet',
    'yellow-dal-rice',
    'black-bean-quesadillas',
  ]

  test('moves accepted recipes into the clean set and changes the hash', async () => {
    const { prisma, tag } = await batchWorld(slugs)

    const strict = await buildBatchReport(prisma, { slugPrefix: tag })
    const estimates = await buildBatchReport(prisma, {
      slugPrefix: tag,
      accept: ['ESTIMATED_FOOD'],
    })
    const both = await buildBatchReport(prisma, {
      slugPrefix: tag,
      accept: ['ESTIMATED_FOOD', 'UNVERIFIED_COMPOSITION'],
    })

    expect(
      [strict.clean, estimates.clean, both.clean].map((rows) => rows.length),
    ).toEqual([1, 2, 3])
    expect(
      new Set([strict.batchHash, estimates.batchHash, both.batchHash]).size,
    ).toBe(3)
    expect(estimates.estimatedFoods).toHaveLength(1)
    expect(both.unknownAllergenFoods.length).toBeGreaterThan(0)
    expect(both.acceptedFlags).toEqual([
      'ESTIMATED_FOOD',
      'UNVERIFIED_COMPOSITION',
    ])
  })

  test('refuses a hash taken without the accepted flags', async () => {
    const { prisma, tag } = await batchWorld(slugs)
    const strict = await buildBatchReport(prisma, { slugPrefix: tag })

    await expect(
      approveBatch(prisma, {
        reviewer: 'Founder',
        batchHashPrefix: strict.batchHash,
        slugPrefix: tag,
        accept: ['ESTIMATED_FOOD', 'UNVERIFIED_COMPOSITION'],
      }),
    ).rejects.toThrow('batch hash')
  })

  test('publishes the accepted recipes', async () => {
    const { prisma, tag } = await batchWorld(slugs)
    const accept = ['ESTIMATED_FOOD', 'UNVERIFIED_COMPOSITION'] as const
    const report = await buildBatchReport(prisma, { slugPrefix: tag, accept })

    const result = await approveBatch(prisma, {
      reviewer: 'Founder',
      batchHashPrefix: report.batchHash,
      slugPrefix: tag,
      accept,
    })

    expect(result.published).toHaveLength(3)
    expect(result.failed).toEqual([])
  })
})

describe('flags that can never be accepted', () => {
  test('keep a recipe out of the batch even when every acceptable flag is accepted', async () => {
    const { prisma, tag } = await batchWorld([
      'tiny-spinach-cheddar-omelet',
      'spinach-cheddar-omelet',
    ])
    const accept = ['ESTIMATED_FOOD', 'UNVERIFIED_COMPOSITION'] as const

    const report = await buildBatchReport(prisma, { slugPrefix: tag, accept })
    const result = await approveBatch(prisma, {
      reviewer: 'Founder',
      batchHashPrefix: report.batchHash,
      slugPrefix: tag,
      accept,
    })

    expect(report.needsLook.map(({ slug }) => slug)).toEqual([
      `${tag}-tiny-spinach-cheddar-omelet`,
    ])
    expect(report.needsLook[0]?.flags).toContain('KCAL_OUTLIER')
    expect(result.published.map(({ name }) => name)).toEqual([
      `${tag}-spinach-cheddar-omelet version 1`,
    ])
  })
})
