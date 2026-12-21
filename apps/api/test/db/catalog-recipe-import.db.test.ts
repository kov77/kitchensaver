import { randomBytes } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import { loadFoodRecords } from '../../src/catalog/food-dataset.js'
import { importFoods } from '../../src/catalog/food-import.js'
import type { FoodRecord } from '../../src/catalog/food-record.schema.js'
import { loadRecipeRecords } from '../../src/catalog/recipe-dataset.js'
import { importRecipes } from '../../src/catalog/recipe-import.js'
import type { RecipeRecord } from '../../src/catalog/recipe-record.schema.js'
import {
  createCatalogClient,
  reviewFood,
  VALID_CLASSIFICATION,
} from '../support/catalog.js'

const foodRecords = loadFoodRecords(
  new URL('../../../../data/foods/foods.json', import.meta.url),
)
const stirFry = loadRecipeRecords(
  new URL('../fixtures/catalog-recipes/', import.meta.url).pathname,
).find(({ slug }) => slug === 'chicken-broccoli-stir-fry')

function isolatedWorld() {
  if (!stirFry) throw new Error('The stir-fry recipe is missing')
  const tag = randomBytes(4).toString('hex')
  const foods = foodRecords.map((food) => ({
    ...food,
    key: `${food.key}-${tag}`,
  }))
  const recipe: RecipeRecord = {
    ...structuredClone(stirFry),
    slug: `${stirFry.slug}-${tag}`,
    ingredients: stirFry.ingredients.map((ingredient) => ({
      ...ingredient,
      food: { ...ingredient.food, key: `${ingredient.food.key}-${tag}` },
    })),
  }
  const byKey = new Map<string, FoodRecord>(
    foods.map((food) => [food.key, food]),
  )
  return { tag, foods, recipe, byKey }
}

async function importedWorld() {
  const prisma = createCatalogClient()
  const world = isolatedWorld()
  await importFoods(prisma, world.foods)
  const report = await importRecipes(prisma, [world.recipe], world.byKey)
  return { prisma, report, ...world }
}

async function versionOf(
  prisma: ReturnType<typeof createCatalogClient>,
  slug: string,
) {
  return prisma.recipeVersion.findFirstOrThrow({
    where: { recipe: { slug } },
    include: {
      recipe: true,
      ingredients: { include: { safetyRules: true } },
      steps: { include: { translations: true } },
      translations: true,
      components: true,
      blockers: true,
    },
  })
}

describe('importing the committed stir-fry recipe', () => {
  test('creates a draft with the computed columns', async () => {
    const { prisma, report, recipe } = await importedWorld()

    const version = await versionOf(prisma, recipe.slug)

    expect(report.created).toEqual([recipe.slug])
    expect(report.blocked).toEqual([])
    expect(version.status).toBe('DRAFT')
    expect(version.activeMinutes).toBe(33)
    expect(version.unattendedMinutes).toBe(20)
    expect(version.totalMinutes).toBe(33)
    expect(version.containsAllergens).toEqual(['SESAME'])
    expect(version.possibleAllergens).toEqual(['SOY', 'WHEAT'])
    expect(version.compositionUnverified).toBe(true)
    expect(version.isVegetarian).toBe(false)
    expect(version.portioningMode).toBe('COMPONENT_BASED')
    expect(version.classification).toEqual(VALID_CLASSIFICATION)
    expect(version.leftovers).toBeNull()
    expect(version.blockers).toEqual([])
  })

  test('stores the computed nutrition per serving and the input hash', async () => {
    const { prisma, recipe } = await importedWorld()

    const version = await versionOf(prisma, recipe.slug)
    const computed = version.computed as {
      nutrition: { totals: { kcal: number }; perServing: { kcal: number } }
    }

    expect(version.inputHash).toMatch(/^[0-9a-f]{16}$/)
    expect(computed.nutrition.perServing.kcal).toBeCloseTo(
      computed.nutrition.totals.kcal / 2,
      9,
    )
  })

  test('stores ingredients, steps, translations, components and the safety rule', async () => {
    const { prisma, recipe } = await importedWorld()

    const version = await versionOf(prisma, recipe.slug)

    expect(version.ingredients).toHaveLength(10)
    expect(version.steps).toHaveLength(9)
    expect(
      version.steps.every(({ translations }) => translations.length === 1),
    ).toBe(true)
    expect(version.translations.map(({ language }) => language)).toEqual(['en'])
    expect(version.components.map(({ key }) => key).sort()).toEqual([
      'rice',
      'stir-fry',
    ])
    const chicken = version.ingredients.find(
      ({ localId }) => localId === 'chicken',
    )
    expect(chicken?.safetyRules).toHaveLength(1)
    expect(chicken?.safetyRules[0]?.minInternalTempF).toBe(165)
    const rice = version.ingredients.find(({ localId }) => localId === 'rice')
    expect(rice?.yieldFactor?.toNumber()).toBe(2.808)
    expect(rice?.yieldBasis).toBeTruthy()
    const garlic = version.ingredients.find(
      ({ localId }) => localId === 'garlic',
    )
    expect(garlic?.displayAmount?.toNumber()).toBe(3)
  })

  test('can be imported again without any change', async () => {
    const { prisma, recipe, byKey } = await importedWorld()

    const second = await importRecipes(prisma, [recipe], byKey)

    expect(second.unchanged).toEqual([recipe.slug])
    expect(second.created).toEqual([])
    expect(second.updated).toEqual([])
  })

  test('keeps the recipes stored before a failing one and finishes on a second run', async () => {
    const prisma = createCatalogClient()
    const { recipe, foods, byKey, tag } = isolatedWorld()
    await importFoods(prisma, foods)
    const second: RecipeRecord = {
      ...structuredClone(recipe),
      slug: `${recipe.slug}-second`,
    }
    const broken: RecipeRecord = {
      ...structuredClone(second),
      swaps: [
        {
          ...(recipe.swaps[0] ?? {
            to: recipe.ingredients[0]?.food ?? {
              key: `food:x-${tag}`,
              revision: 1,
            },
            ratio: 1,
          }),
          ingredientId: 'not-an-ingredient',
        },
      ],
    }

    await expect(
      importRecipes(prisma, [recipe, broken], byKey),
    ).rejects.toThrow(/Unknown local id not-an-ingredient/)
    const stored = await prisma.recipeVersion.findMany({
      where: { recipe: { slug: { in: [recipe.slug, second.slug] } } },
      select: { recipe: { select: { slug: true } } },
    })
    expect(stored.map(({ recipe: { slug } }) => slug)).toEqual([recipe.slug])

    const retry = await importRecipes(prisma, [recipe, second], byKey)

    expect(retry.unchanged).toEqual([recipe.slug])
    expect(retry.created).toEqual([second.slug])
  })

  test('updates a draft whose quantity changed and replaces its content', async () => {
    const { prisma, recipe, byKey } = await importedWorld()
    const changed = structuredClone(recipe)
    const chicken = changed.ingredients.find(({ id }) => id === 'chicken')
    if (chicken) chicken.grams = 400

    const report = await importRecipes(prisma, [changed], byKey)

    const version = await versionOf(prisma, recipe.slug)
    expect(report.updated).toEqual([recipe.slug])
    expect(version.ingredients).toHaveLength(10)
    expect(
      version.ingredients
        .find(({ localId }) => localId === 'chicken')
        ?.grams.toNumber(),
    ).toBe(400)
  })

  test('reports a conflict instead of changing a reviewed version', async () => {
    const { prisma, recipe, byKey, foods } = await importedWorld()
    for (const food of foods) {
      await reviewFood(prisma, { foodKey: food.key, revision: food.revision })
    }
    const version = await versionOf(prisma, recipe.slug)
    await prisma.recipeVersion.update({
      where: { id: version.id },
      data: {
        status: 'REVIEWED',
        reviewedBy: 'tester',
        reviewedAt: new Date(),
      },
    })
    const changed = structuredClone(recipe)
    const chicken = changed.ingredients.find(({ id }) => id === 'chicken')
    if (chicken) chicken.grams = 400

    const report = await importRecipes(prisma, [changed], byKey)

    expect(report.conflicts).toEqual([
      { slug: recipe.slug, version: 1, status: 'REVIEWED' },
    ])
    const stored = await versionOf(prisma, recipe.slug)
    expect(
      stored.ingredients
        .find(({ localId }) => localId === 'chicken')
        ?.grams.toNumber(),
    ).toBe(300)
  })

  test('stores the blockers of a recipe that fails a check and still keeps it as a draft', async () => {
    const prisma = createCatalogClient()
    const { foods, recipe, byKey } = isolatedWorld()
    await importFoods(prisma, foods)
    const unsafe = structuredClone(recipe)
    unsafe.safety = []

    const report = await importRecipes(prisma, [unsafe], byKey)

    expect(report.blocked).toEqual([
      { slug: recipe.slug, codes: ['SAFETY_TEMPERATURE_MISSING'] },
    ])
    const version = await versionOf(prisma, recipe.slug)
    expect(version.status).toBe('DRAFT')
    expect(version.blockers.map(({ code }) => code)).toEqual([
      'SAFETY_TEMPERATURE_MISSING',
    ])
  })

  test('refuses to import a recipe before its foods exist', async () => {
    const prisma = createCatalogClient()
    const { recipe, byKey } = isolatedWorld()

    await expect(importRecipes(prisma, [recipe], byKey)).rejects.toThrow(
      /Import the foods first/,
    )
  })

  test('a draft recipe cannot be published while a food it uses is still a draft', async () => {
    const { prisma, recipe } = await importedWorld()
    const version = await versionOf(prisma, recipe.slug)

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: {
          status: 'REVIEWED',
          reviewedBy: 'tester',
          reviewedAt: new Date(),
        },
      }),
    ).rejects.toThrow(/every food it uses is reviewed or published/)
  })
})

describe('what a re-import notices', () => {
  test('rewrites the blockers when a food is corrected in the same revision', async () => {
    const prisma = createCatalogClient()
    const { foods, recipe } = isolatedWorld()
    const broken = new Map<string, FoodRecord>(
      foods.map((food) =>
        food.c0Key === 'soy_sauce'
          ? [
              food.key,
              {
                ...food,
                allergenMetadata: {
                  status: 'UNKNOWN' as const,
                  reason: 'DATA_GAP' as const,
                  possibleAllergens: [],
                },
              },
            ]
          : [food.key, food],
      ),
    )
    await importFoods(prisma, foods)
    const first = await importRecipes(prisma, [recipe], broken)
    const fixed = new Map<string, FoodRecord>(
      foods.map((food) => [food.key, food]),
    )

    const second = await importRecipes(prisma, [recipe], fixed)

    expect(first.blocked).toEqual([
      { slug: recipe.slug, codes: ['ALLERGEN_DATA_GAP'] },
    ])
    expect(second.updated).toEqual([recipe.slug])
    expect(second.blocked).toEqual([])
    const version = await versionOf(prisma, recipe.slug)
    expect(version.blockers).toEqual([])
  })

  test('reports a kind change as a conflict and keeps going', async () => {
    const prisma = createCatalogClient()
    const { foods, recipe, byKey } = isolatedWorld()
    await importFoods(prisma, foods)
    await importRecipes(prisma, [recipe], byKey)

    const report = await importRecipes(
      prisma,
      [{ ...recipe, kind: 'COMPONENT' }],
      byKey,
    )

    expect(report.conflicts).toEqual([
      { slug: recipe.slug, version: 1, status: 'KIND_DISH' },
    ])
    expect(report.blocked).toEqual([])
  })

  test('does not call a conflicting reviewed recipe blocked', async () => {
    const { prisma, recipe, byKey, foods } = await importedWorld()
    for (const food of foods) {
      await reviewFood(prisma, { foodKey: food.key, revision: food.revision })
    }
    const version = await versionOf(prisma, recipe.slug)
    await prisma.recipeVersion.update({
      where: { id: version.id },
      data: {
        status: 'REVIEWED',
        reviewedBy: 'tester',
        reviewedAt: new Date(),
      },
    })
    const changed = structuredClone(recipe)
    changed.safety = []

    const report = await importRecipes(prisma, [changed], byKey)

    expect(report.conflicts).toHaveLength(1)
    expect(report.blocked).toEqual([])
  })
})

describe('a recipe with blockers cannot leave draft', () => {
  test('the database refuses to review it', async () => {
    const prisma = createCatalogClient()
    const { foods, recipe, byKey } = isolatedWorld()
    await importFoods(prisma, foods)
    for (const food of foods) {
      await reviewFood(prisma, { foodKey: food.key, revision: food.revision })
    }
    const unsafe = structuredClone(recipe)
    unsafe.safety = []
    await importRecipes(prisma, [unsafe], byKey)
    const version = await versionOf(prisma, recipe.slug)

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: {
          status: 'REVIEWED',
          reviewedBy: 'tester',
          reviewedAt: new Date(),
        },
      }),
    ).rejects.toThrow(/with blockers cannot leave DRAFT/)
  })

  test('the same recipe can be reviewed once its blockers are gone', async () => {
    const prisma = createCatalogClient()
    const { foods, recipe, byKey } = isolatedWorld()
    await importFoods(prisma, foods)
    for (const food of foods) {
      await reviewFood(prisma, { foodKey: food.key, revision: food.revision })
    }
    await importRecipes(prisma, [recipe], byKey)
    const version = await versionOf(prisma, recipe.slug)

    const reviewed = await prisma.recipeVersion.update({
      where: { id: version.id },
      data: {
        status: 'REVIEWED',
        reviewedBy: 'tester',
        reviewedAt: new Date(),
      },
    })

    expect(reviewed.status).toBe('REVIEWED')
  })
})

describe('importing the whole committed wave of recipes', () => {
  test('every recipe passes the database constraints and stays a draft', async () => {
    const prisma = createCatalogClient()
    const tag = randomBytes(4).toString('hex')
    const foods = foodRecords.map((food) => ({
      ...food,
      key: `${food.key}-${tag}`,
    }))
    const byKey = new Map<string, FoodRecord>(
      foods.map((food) => [food.key, food]),
    )
    const recipes = loadRecipeRecords(
      new URL('../../../../data/recipes/', import.meta.url).pathname,
    ).map((recipe) => ({
      ...recipe,
      slug: `${recipe.slug}-${tag}`,
      ingredients: recipe.ingredients.map((ingredient) => ({
        ...ingredient,
        food: { ...ingredient.food, key: `${ingredient.food.key}-${tag}` },
      })),
    }))
    await importFoods(prisma, foods)

    const report = await importRecipes(prisma, recipes, byKey)

    expect(report.created).toHaveLength(recipes.length)
    expect(report.blocked).toEqual([])
    const stored = await prisma.recipeVersion.findMany({
      where: { recipe: { slug: { in: recipes.map(({ slug }) => slug) } } },
    })
    expect(stored.every(({ status }) => status === 'DRAFT')).toBe(true)
    expect(stored.filter(({ mealPrep }) => mealPrep)).toHaveLength(
      recipes.filter(({ mealPrep }) => mealPrep).length,
    )
  })
})
