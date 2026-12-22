import { randomBytes } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import {
  checkRelease,
  publishRelease,
  type ReleaseManifest,
} from '../../src/catalog/catalog-release.js'
import { loadFoodRecords } from '../../src/catalog/food-dataset.js'
import type { FoodRecord } from '../../src/catalog/food-record.schema.js'
import { importRecipes } from '../../src/catalog/recipe-import.js'
import { loadRecipeRecords } from '../../src/catalog/recipe-dataset.js'
import type { RecipeRecord } from '../../src/catalog/recipe-record.schema.js'
import { validateRecipe } from '../../src/catalog/recipe-validation.js'
import { createCatalogClient } from '../support/catalog.js'

const ACCEPT = ['ESTIMATED_FOOD', 'UNVERIFIED_COMPOSITION'] as const

const foodRecords = loadFoodRecords(
  new URL('../../../../data/foods/foods.json', import.meta.url),
)
const fixtureRecipes = loadRecipeRecords(
  new URL('../fixtures/catalog-recipes/', import.meta.url).pathname,
)

function releaseWorld(
  releaseSlugs: readonly string[],
  extraSlugs: readonly string[] = [],
) {
  const prisma = createCatalogClient()
  const tag = randomBytes(4).toString('hex')
  const foods: FoodRecord[] = foodRecords.map((food) => ({
    ...food,
    key: `${food.key}-${tag}`,
  }))
  const byKey = new Map(foods.map((food) => [food.key, food]))
  const tagged = (fixtureSlug: string): RecipeRecord => {
    const fixture = fixtureRecipes.find(({ slug }) => slug === fixtureSlug)
    if (!fixture) throw new Error(`The fixture ${fixtureSlug} is missing`)
    return {
      ...structuredClone(fixture),
      slug: `${tag}-${fixture.slug}`,
      ingredients: fixture.ingredients.map((ingredient) => ({
        ...ingredient,
        food: { ...ingredient.food, key: `${ingredient.food.key}-${tag}` },
      })),
    }
  }
  const recipes = releaseSlugs.map(tagged)
  const extras = extraSlugs.map(tagged)
  const manifest: ReleaseManifest = {
    name: `test-${tag}`,
    foods: foods.length,
    recipes: recipes.map((record) => ({
      slug: record.slug,
      version: record.version,
      inputHash: validateRecipe(record, byKey).inputHash,
    })),
  }
  return { prisma, tag, foods, byKey, recipes, extras, manifest }
}

async function statusOf(
  prisma: ReturnType<typeof createCatalogClient>,
  slug: string,
) {
  const version = await prisma.recipeVersion.findFirst({
    where: { recipe: { slug } },
    select: { status: true },
  })
  return version?.status ?? null
}

describe('publishing a catalog release', () => {
  test('publishes the release recipes whose flags are accepted and holds the others', async () => {
    const { prisma, tag, foods, recipes, manifest } = releaseWorld([
      'tiny-spinach-cheddar-omelet',
      'spinach-cheddar-omelet',
    ])

    const report = await publishRelease(prisma, {
      manifest,
      foods,
      recipes: [...recipes],
      reviewer: 'Founder',
      accept: ACCEPT,
    })

    expect(report.published).toEqual([
      { slug: `${tag}-spinach-cheddar-omelet`, version: 1 },
    ])
    expect(report.held).toEqual([
      expect.objectContaining({ slug: `${tag}-tiny-spinach-cheddar-omelet` }),
    ])
    expect(report.held[0]?.flags).toContain('KCAL_OUTLIER')
    expect(report.failed).toEqual([])
    expect(await statusOf(prisma, `${tag}-spinach-cheddar-omelet`)).toBe(
      'PUBLISHED',
    )
    expect(await statusOf(prisma, `${tag}-tiny-spinach-cheddar-omelet`)).toBe(
      'DRAFT',
    )
  })

  test('never touches a draft that is not part of the release', async () => {
    const { prisma, tag, foods, byKey, recipes, extras, manifest } =
      releaseWorld(['spinach-cheddar-omelet'], ['overnight-oats-berries'])
    const request = {
      manifest,
      foods,
      recipes: [...recipes, ...extras],
      reviewer: 'Founder',
      accept: ACCEPT,
    }
    await publishRelease(prisma, request)
    await importRecipes(prisma, extras, byKey)

    await publishRelease(prisma, request)

    expect(await statusOf(prisma, `${tag}-overnight-oats-berries`)).toBe(
      'DRAFT',
    )
  })

  test('can run again and changes nothing the second time', async () => {
    const { prisma, tag, foods, recipes, manifest } = releaseWorld([
      'tiny-spinach-cheddar-omelet',
      'spinach-cheddar-omelet',
    ])
    const request = {
      manifest,
      foods,
      recipes: [...recipes],
      reviewer: 'Founder',
      accept: ACCEPT,
    }
    await publishRelease(prisma, request)

    const second = await publishRelease(prisma, request)

    expect(second.published).toEqual([])
    expect(second.alreadyPublished).toEqual([
      { slug: `${tag}-spinach-cheddar-omelet`, version: 1 },
    ])
    expect(second.held).toHaveLength(1)
  })

  test('holds a recipe whose acceptable flags were not accepted', async () => {
    const { prisma, tag, foods, recipes, manifest } = releaseWorld([
      'black-bean-quesadillas',
    ])

    const report = await publishRelease(prisma, {
      manifest,
      foods,
      recipes: [...recipes],
      reviewer: 'Founder',
      accept: [],
    })

    expect(report.published).toEqual([])
    expect(report.held[0]?.flags).toContain('UNVERIFIED_COMPOSITION')
    expect(await statusOf(prisma, `${tag}-black-bean-quesadillas`)).toBe(
      'DRAFT',
    )
  })

  test('stops before writing when a recipe differs from the release', async () => {
    const { prisma, tag, foods, recipes, manifest } = releaseWorld([
      'spinach-cheddar-omelet',
    ])
    const [first] = manifest.recipes
    if (!first) throw new Error('The manifest is empty')

    await expect(
      publishRelease(prisma, {
        manifest: {
          ...manifest,
          recipes: [{ ...first, inputHash: '0'.repeat(16) }],
        },
        foods,
        recipes: [...recipes],
        reviewer: 'Founder',
        accept: ACCEPT,
      }),
    ).rejects.toThrow(/does not match its data/)
    expect(await statusOf(prisma, `${tag}-spinach-cheddar-omelet`)).toBeNull()
  })
})

describe('checking a catalog release', () => {
  test('reports without writing anything', async () => {
    const { prisma, tag, foods, recipes, manifest } = releaseWorld([
      'spinach-cheddar-omelet',
    ])

    const before = await checkRelease(prisma, {
      manifest,
      foods,
      recipes: [...recipes],
      accept: ACCEPT,
    })
    await publishRelease(prisma, {
      manifest,
      foods,
      recipes: [...recipes],
      reviewer: 'Founder',
      accept: ACCEPT,
    })
    const after = await checkRelease(prisma, {
      manifest,
      foods,
      recipes: [...recipes],
      accept: ACCEPT,
    })

    expect(before.notImported).toEqual([
      { slug: `${tag}-spinach-cheddar-omelet`, version: 1 },
    ])
    expect(after.alreadyPublished).toHaveLength(1)
  })
})
