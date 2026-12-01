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
  new URL('../../../../data/recipes/', import.meta.url).pathname,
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
