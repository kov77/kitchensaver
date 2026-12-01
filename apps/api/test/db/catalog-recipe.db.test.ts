import { randomUUID } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import type { Prisma } from '../../src/generated/prisma/client.js'
import {
  createCatalogClient,
  createDraftVersionWithContent,
  createFoodItem,
  createRecipeVersion,
  isStillWaiting,
  openTransaction,
  reviewRecipeVersion,
  VALID_CLASSIFICATION,
} from '../support/catalog.js'

type CatalogClient = ReturnType<typeof createCatalogClient>

type VersionOverrides = Partial<Prisma.RecipeVersionUncheckedCreateInput>

const FROZEN_CHILD = /cannot change; create a new version/

describe('recipe version values', () => {
  test('stores a draft with its classification and times', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma)

    expect(version.status).toBe('DRAFT')
    expect(version.totalMinutes).toBe(25)
  })

  test.each<[string, VersionOverrides, string]>([
    ['version zero', { version: 0 }, 'recipe_version_number_positive'],
    ['difficulty 4', { difficulty: 4 }, 'recipe_version_ranges'],
    ['zero servings', { servings: 0 }, 'recipe_version_ranges'],
    ['25 servings', { servings: 25 }, 'recipe_version_ranges'],
    [
      'a total shorter than the active time',
      { activeMinutes: 30, totalMinutes: 20 },
      'recipe_version_times',
    ],
    [
      'a total longer than active plus unattended time',
      { activeMinutes: 10, unattendedMinutes: 5, totalMinutes: 16 },
      'recipe_version_times',
    ],
    [
      'negative unattended time',
      { unattendedMinutes: -1 },
      'recipe_version_times',
    ],
    [
      'a vegan recipe that is not vegetarian',
      { isVegan: true, isVegetarian: false },
      'recipe_version_vegan_is_vegetarian',
    ],
    ['an empty cuisine', { cuisine: ' ' }, 'recipe_version_texts_not_empty'],
    [
      'a kitchen test date without a tester',
      { kitchenTestedAt: new Date() },
      'recipe_version_kitchen_test',
    ],
  ])('rejects %s', async (_name, overrides, constraint) => {
    const prisma = createCatalogClient()

    await expect(createRecipeVersion(prisma, overrides)).rejects.toThrow(
      new RegExp(constraint),
    )
  })

  test('accepts a total equal to the active time and to the sum', async () => {
    const prisma = createCatalogClient()

    const sequential = await createRecipeVersion(prisma, {
      activeMinutes: 10,
      unattendedMinutes: 20,
      totalMinutes: 10,
    })
    const waiting = await createRecipeVersion(prisma, {
      activeMinutes: 10,
      unattendedMinutes: 20,
      totalMinutes: 30,
    })

    expect(sequential.totalMinutes).toBe(10)
    expect(waiting.totalMinutes).toBe(30)
  })

  test('rejects a recipe slug that is not lowercase words', async () => {
    const prisma = createCatalogClient()

    await expect(
      prisma.recipe.create({ data: { slug: 'Bad Slug', kind: 'DISH' } }),
    ).rejects.toThrow(/recipe_slug_format/)
  })

  test('refuses a second version number for the same recipe', async () => {
    const prisma = createCatalogClient()
    const first = await createRecipeVersion(prisma)

    await expect(
      createRecipeVersion(prisma, {}, { recipeId: first.recipeId }),
    ).rejects.toThrow()
  })

  test('refuses to review a version without the computed result and hash', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: {
          status: 'REVIEWED',
          reviewedBy: 'tester',
          reviewedAt: new Date(),
          classification: VALID_CLASSIFICATION,
        },
      }),
    ).rejects.toThrow(/recipe_version_review/)
  })
})

describe('recipe version entry into the lifecycle', () => {
  test.each(['REVIEWED', 'PUBLISHED', 'RETIRED'] as const)(
    'refuses to create a version directly as %s',
    async (status) => {
      const prisma = createCatalogClient()

      await expect(
        createRecipeVersion(prisma, {
          status,
          reviewedBy: 'tester',
          reviewedAt: new Date(),
          computed: {},
          inputHash: 'hash',
          classification: VALID_CLASSIFICATION,
          retiredAt: status === 'RETIRED' ? new Date() : null,
          retiredReason: status === 'RETIRED' ? 'QUALITY' : null,
        }),
      ).rejects.toThrow(/must start as DRAFT/)
    },
  )

  test('refuses to review a version that uses a draft food', async () => {
    const prisma = createCatalogClient()
    const { version } = await createDraftVersionWithContent(prisma)
    const draftFood = await createFoodItem(prisma)
    await prisma.recipeIngredient.create({
      data: {
        recipeVersionId: version.id,
        localId: 'unreviewed',
        position: 1,
        foodKey: draftFood.foodKey,
        foodRevision: draftFood.revision,
        grams: 10,
        form: 'RAW',
        role: 'SIDE',
      },
    })

    await expect(reviewRecipeVersion(prisma, version.id)).rejects.toThrow(
      /every food it uses is reviewed or published/,
    )
  })

  test('refuses to review a version whose swap target is a draft food', async () => {
    const prisma = createCatalogClient()
    const { version, ingredient } = await createDraftVersionWithContent(prisma)
    const draftFood = await createFoodItem(prisma)
    await prisma.recipeSwap.create({
      data: {
        recipeVersionId: version.id,
        ingredientId: ingredient.id,
        toFoodKey: draftFood.foodKey,
        toFoodRevision: draftFood.revision,
        ratio: 1,
      },
    })

    await expect(reviewRecipeVersion(prisma, version.id)).rejects.toThrow(
      /every food it uses is reviewed or published/,
    )
  })

  test('reviews a version once every food is reviewed', async () => {
    const prisma = createCatalogClient()
    const { version } = await createDraftVersionWithContent(prisma)

    const reviewed = await reviewRecipeVersion(prisma, version.id)

    expect(reviewed.status).toBe('REVIEWED')
  })

  test('a version cannot gain a row while another session reviews it', async () => {
    const prisma = createCatalogClient()
    const otherSession = createCatalogClient()
    const { version, food } = await createDraftVersionWithContent(prisma)
    const reviewing = openTransaction(otherSession, (transaction) =>
      transaction.recipeVersion.update({
        where: { id: version.id },
        data: {
          status: 'REVIEWED',
          reviewedBy: 'tester',
          reviewedAt: new Date(),
          computed: {},
          inputHash: 'hash',
          classification: VALID_CLASSIFICATION,
        },
      }),
    )
    await reviewing.ready
    const inserting = prisma.recipeIngredient.create({
      data: {
        recipeVersionId: version.id,
        localId: 'late',
        position: 5,
        foodKey: food.foodKey,
        foodRevision: food.revision,
        grams: 10,
        form: 'RAW',
        role: 'SIDE',
      },
    })

    expect(await isStillWaiting(inserting)).toBe(true)
    reviewing.release()
    await reviewing.finished

    await expect(inserting).rejects.toThrow(FROZEN_CHILD)
    expect(
      await prisma.recipeIngredient.count({
        where: { recipeVersionId: version.id, localId: 'late' },
      }),
    ).toBe(0)
  })

  test('a review waits for an ingredient that another session is adding and then sees it', async () => {
    const prisma = createCatalogClient()
    const otherSession = createCatalogClient()
    const { version } = await createDraftVersionWithContent(prisma)
    const draftFood = await createFoodItem(prisma)
    const adding = openTransaction(otherSession, (transaction) =>
      transaction.recipeIngredient.create({
        data: {
          recipeVersionId: version.id,
          localId: 'unreviewed',
          position: 1,
          foodKey: draftFood.foodKey,
          foodRevision: draftFood.revision,
          grams: 10,
          form: 'RAW',
          role: 'SIDE',
        },
      }),
    )
    await adding.ready
    const reviewing = reviewRecipeVersion(prisma, version.id)

    expect(await isStillWaiting(reviewing)).toBe(true)
    adding.release()
    await adding.finished

    await expect(reviewing).rejects.toThrow(
      /every food it uses is reviewed or published/,
    )
  })

  test('refuses to publish a version once one of its foods is retired', async () => {
    const prisma = createCatalogClient()
    const { version, food } = await createDraftVersionWithContent(prisma)
    await reviewRecipeVersion(prisma, version.id)
    await prisma.foodItem.update({
      where: {
        foodKey_revision: { foodKey: food.foodKey, revision: food.revision },
      },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SAFETY_DEFECT',
      },
    })

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: { status: 'PUBLISHED' },
      }),
    ).rejects.toThrow(/every food it uses is reviewed or published/)
  })

  test('still publishes when every food is reviewed or published', async () => {
    const prisma = createCatalogClient()
    const { version, food } = await createDraftVersionWithContent(prisma)
    await reviewRecipeVersion(prisma, version.id)
    await prisma.foodItem.update({
      where: {
        foodKey_revision: { foodKey: food.foodKey, revision: food.revision },
      },
      data: { status: 'PUBLISHED' },
    })

    const published = await prisma.recipeVersion.update({
      where: { id: version.id },
      data: { status: 'PUBLISHED' },
    })

    expect(published.status).toBe('PUBLISHED')
  })
})

describe('rows that belong to the same recipe version', () => {
  test('refuses a swap that names an ingredient of another version', async () => {
    const prisma = createCatalogClient()
    const first = await createDraftVersionWithContent(prisma)
    const second = await createDraftVersionWithContent(prisma)

    await expect(
      prisma.recipeSwap.create({
        data: {
          recipeVersionId: second.version.id,
          ingredientId: first.ingredient.id,
          toFoodKey: second.food.foodKey,
          toFoodRevision: second.food.revision,
          ratio: 1,
        },
      }),
    ).rejects.toThrow(/recipe_swap_ingredientId_recipeVersionId_fkey/)
  })

  test('refuses a safety rule for an ingredient of another version', async () => {
    const prisma = createCatalogClient()
    const first = await createDraftVersionWithContent(prisma)
    const second = await createDraftVersionWithContent(prisma)
    await prisma.recipeSafety.deleteMany({
      where: { recipeVersionId: first.version.id },
    })

    await expect(
      prisma.recipeSafety.create({
        data: {
          recipeVersionId: second.version.id,
          ingredientId: first.ingredient.id,
          productClass: 'poultry',
          minInternalTempF: 165,
          sourceName: 'FSIS',
          sourceRetrievedAt: new Date('2026-11-28'),
        },
      }),
    ).rejects.toThrow(/recipe_safety_ingredientId_recipeVersionId_fkey/)
  })

  test('refuses an ingredient that uses a component of another version', async () => {
    const prisma = createCatalogClient()
    const first = await createDraftVersionWithContent(prisma)
    const second = await createDraftVersionWithContent(prisma)
    const otherComponent = await prisma.recipeComponent.findFirstOrThrow({
      where: { recipeVersionId: first.version.id },
    })

    await expect(
      prisma.recipeIngredient.update({
        where: { id: second.ingredient.id },
        data: { componentId: otherComponent.id },
      }),
    ).rejects.toThrow(/recipe_ingredient_componentId_recipeVersionId_fkey/)
  })
})

describe('one published version per recipe', () => {
  async function recipeWithTwoReviewedVersions() {
    const prisma = createCatalogClient()
    const first = await createRecipeVersion(prisma)
    const second = await createRecipeVersion(
      prisma,
      { version: 2 },
      { recipeId: first.recipeId },
    )
    await reviewRecipeVersion(prisma, first.id)
    await reviewRecipeVersion(prisma, second.id)
    return { prisma, first, second }
  }

  test('refuses to publish a second version while another is published', async () => {
    const { prisma, first, second } = await recipeWithTwoReviewedVersions()
    await prisma.recipeVersion.update({
      where: { id: first.id },
      data: { status: 'PUBLISHED' },
    })

    await expect(
      prisma.recipeVersion.update({
        where: { id: second.id },
        data: { status: 'PUBLISHED' },
      }),
    ).rejects.toThrow(/recipe_version_one_published_per_recipe|Unique/)
  })

  test('allows the next version once the previous one is retired', async () => {
    const { prisma, first, second } = await recipeWithTwoReviewedVersions()
    await prisma.recipeVersion.update({
      where: { id: first.id },
      data: { status: 'PUBLISHED' },
    })
    await prisma.recipeVersion.update({
      where: { id: first.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SUPERSEDED',
      },
    })

    const published = await prisma.recipeVersion.update({
      where: { id: second.id },
      data: { status: 'PUBLISHED' },
    })

    expect(published.status).toBe('PUBLISHED')
  })

  test('allows published versions of different recipes', async () => {
    const prisma = createCatalogClient()
    const first = await createRecipeVersion(prisma)
    const second = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, first.id)
    await reviewRecipeVersion(prisma, second.id)

    const published = await Promise.all(
      [first, second].map(({ id }) =>
        prisma.recipeVersion.update({
          where: { id },
          data: { status: 'PUBLISHED' },
        }),
      ),
    )

    expect(published.map(({ status }) => status)).toEqual([
      'PUBLISHED',
      'PUBLISHED',
    ])
  })
})

describe('recipe version lifecycle', () => {
  test.each<[string, VersionOverrides]>([
    ['the cuisine', { cuisine: 'Thai' }],
    ['the servings', { servings: 4 }],
    ['the total time', { totalMinutes: 28 }],
    ['the computed result', { computed: { kcal: 1 } }],
    ['the input hash', { inputHash: 'other' }],
    ['the allergen summary', { containsAllergens: ['MILK'] }],
    ['the unverified flag', { compositionUnverified: true }],
    ['the origin', { origin: 'IMPORTED' }],
    ['the vegetarian flag', { isVegetarian: true }],
  ])('refuses to change %s of a reviewed version', async (_name, data) => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeVersion.update({ where: { id: version.id }, data }),
    ).rejects.toThrow(/cannot change; create a new revision/)
  })

  test('still accepts the kitchen test after publishing', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)
    await prisma.recipeVersion.update({
      where: { id: version.id },
      data: { status: 'PUBLISHED' },
    })

    const tested = await prisma.recipeVersion.update({
      where: { id: version.id },
      data: { kitchenTestedAt: new Date(), testedBy: 'cook' },
    })

    expect(tested.testedBy).toBe('cook')
  })

  test.each([
    ['SUPERSEDED'],
    ['QUALITY'],
    ['LICENSE'],
    ['SAFETY_DEFECT'],
  ] as const)('retires a published version for %s', async (retiredReason) => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)
    await prisma.recipeVersion.update({
      where: { id: version.id },
      data: { status: 'PUBLISHED' },
    })

    const retired = await prisma.recipeVersion.update({
      where: { id: version.id },
      data: { status: 'RETIRED', retiredAt: new Date(), retiredReason },
    })

    expect(retired.retiredReason).toBe(retiredReason)
  })

  test('refuses to retire without a reason', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: { status: 'RETIRED' },
      }),
    ).rejects.toThrow(/recipe_version_retirement/)
  })

  test('refuses to move a published version back', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)
    await prisma.recipeVersion.update({
      where: { id: version.id },
      data: { status: 'PUBLISHED' },
    })

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: { status: 'REVIEWED' },
      }),
    ).rejects.toThrow(/can only move forward/)
  })

  test('refuses to delete a reviewed version', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeVersion.delete({ where: { id: version.id } }),
    ).rejects.toThrow(/cannot be deleted/)
  })

  test('a new version of the same recipe is the way to change content', async () => {
    const prisma = createCatalogClient()
    const first = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, first.id)

    const second = await createRecipeVersion(
      prisma,
      { version: 2, cuisine: 'Thai' },
      { recipeId: first.recipeId },
    )

    expect(second.cuisine).toBe('Thai')
    expect(
      (await prisma.recipeVersion.findUnique({ where: { id: first.id } }))
        ?.cuisine,
    ).toBe('American')
  })
})

describe('content of a recipe version', () => {
  test('stays editable and deletable while the version is a draft', async () => {
    const prisma = createCatalogClient()
    const { version, ingredient, step } =
      await createDraftVersionWithContent(prisma)

    await prisma.recipeIngredient.update({
      where: { id: ingredient.id },
      data: { grams: 150 },
    })
    await prisma.recipeStep.update({
      where: { id: step.id },
      data: { durationMinutes: 7 },
    })
    await prisma.recipeVersion.delete({ where: { id: version.id } })

    expect(
      await prisma.recipeIngredient.count({
        where: { recipeVersionId: version.id },
      }),
    ).toBe(0)
    expect(
      await prisma.recipeStepTranslation.count({
        where: { recipeStepId: step.id },
      }),
    ).toBe(0)
  })

  const rowsOfVersion: [
    string,
    (prisma: CatalogClient, recipeVersionId: string) => Promise<number>,
    (prisma: CatalogClient, recipeVersionId: string) => Promise<unknown>,
  ][] = [
    [
      'recipe_component',
      (prisma, recipeVersionId) =>
        prisma.recipeComponent.count({ where: { recipeVersionId } }),
      (prisma, recipeVersionId) =>
        prisma.recipeComponent.deleteMany({ where: { recipeVersionId } }),
    ],
    [
      'recipe_ingredient',
      (prisma, recipeVersionId) =>
        prisma.recipeIngredient.count({ where: { recipeVersionId } }),
      (prisma, recipeVersionId) =>
        prisma.recipeIngredient.deleteMany({ where: { recipeVersionId } }),
    ],
    [
      'recipe_swap',
      (prisma, recipeVersionId) =>
        prisma.recipeSwap.count({ where: { recipeVersionId } }),
      (prisma, recipeVersionId) =>
        prisma.recipeSwap.deleteMany({ where: { recipeVersionId } }),
    ],
    [
      'recipe_step',
      (prisma, recipeVersionId) =>
        prisma.recipeStep.count({ where: { recipeVersionId } }),
      (prisma, recipeVersionId) =>
        prisma.recipeStep.deleteMany({ where: { recipeVersionId } }),
    ],
    [
      'recipe_translation',
      (prisma, recipeVersionId) =>
        prisma.recipeTranslation.count({ where: { recipeVersionId } }),
      (prisma, recipeVersionId) =>
        prisma.recipeTranslation.deleteMany({ where: { recipeVersionId } }),
    ],
    [
      'recipe_safety',
      (prisma, recipeVersionId) =>
        prisma.recipeSafety.count({ where: { recipeVersionId } }),
      (prisma, recipeVersionId) =>
        prisma.recipeSafety.deleteMany({ where: { recipeVersionId } }),
    ],
  ]

  test.each(rowsOfVersion)(
    'refuses to delete the rows of %s after review',
    async (_table, count, remove) => {
      const prisma = createCatalogClient()
      const { version } = await createDraftVersionWithContent(prisma)
      await reviewRecipeVersion(prisma, version.id)
      expect(await count(prisma, version.id)).toBe(1)

      await expect(remove(prisma, version.id)).rejects.toThrow(FROZEN_CHILD)
      expect(await count(prisma, version.id)).toBe(1)
    },
  )

  test('refuses to change an ingredient of a reviewed version', async () => {
    const prisma = createCatalogClient()
    const { version, ingredient } = await createDraftVersionWithContent(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeIngredient.update({
        where: { id: ingredient.id },
        data: { grams: 1 },
      }),
    ).rejects.toThrow(FROZEN_CHILD)
  })

  test('refuses to move a draft ingredient into a reviewed version', async () => {
    const prisma = createCatalogClient()
    const { ingredient } = await createDraftVersionWithContent(prisma)
    const reviewed = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, reviewed.id)

    await expect(
      prisma.recipeIngredient.update({
        where: { id: ingredient.id },
        data: { recipeVersionId: reviewed.id },
      }),
    ).rejects.toThrow(FROZEN_CHILD)
  })

  test('refuses to move an ingredient out of a reviewed version', async () => {
    const prisma = createCatalogClient()
    const { version, ingredient } = await createDraftVersionWithContent(prisma)
    const draft = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeIngredient.update({
        where: { id: ingredient.id },
        data: { recipeVersionId: draft.id },
      }),
    ).rejects.toThrow(FROZEN_CHILD)
  })

  test('refuses a plain SQL delete of a reviewed version', async () => {
    const prisma = createCatalogClient()
    const { version } = await createDraftVersionWithContent(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.$executeRaw`DELETE FROM "recipe_version" WHERE "id" = ${version.id}::uuid`,
    ).rejects.toThrow()
    expect(
      await prisma.recipeVersion.count({ where: { id: version.id } }),
    ).toBe(1)
  })

  test('refuses to add an ingredient to a reviewed version', async () => {
    const prisma = createCatalogClient()
    const { version, food } = await createDraftVersionWithContent(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeIngredient.create({
        data: {
          recipeVersionId: version.id,
          localId: 'extra',
          position: 1,
          foodKey: food.foodKey,
          foodRevision: food.revision,
          grams: 10,
          form: 'RAW',
          role: 'SIDE',
        },
      }),
    ).rejects.toThrow(FROZEN_CHILD)
  })

  test('refuses to change a step translation of a reviewed version', async () => {
    const prisma = createCatalogClient()
    const { version, step } = await createDraftVersionWithContent(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeStepTranslation.update({
        where: {
          recipeStepId_language: { recipeStepId: step.id, language: 'en' },
        },
        data: { text: 'Cook it differently.' },
      }),
    ).rejects.toThrow(FROZEN_CHILD)
    await expect(
      prisma.recipeStepTranslation.create({
        data: { recipeStepId: step.id, language: 'es', text: 'Cocínalo.' },
      }),
    ).rejects.toThrow(FROZEN_CHILD)
  })

  test('refuses a component yield on a reviewed version', async () => {
    const prisma = createCatalogClient()
    const derived = await createFoodItem(prisma)
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.componentYield.create({
        data: {
          recipeVersionId: version.id,
          finishedMassG: 500,
          derivedFoodKey: derived.foodKey,
        },
      }),
    ).rejects.toThrow(FROZEN_CHILD)
  })

  test('still accepts blockers written by the validator after publishing', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)

    const blocker = await prisma.recipeBlocker.create({
      data: {
        recipeVersionId: version.id,
        code: 'TEMPERATURE_MISSING',
        details: { ingredient: 'chicken' },
      },
    })

    expect(blocker.code).toBe('TEMPERATURE_MISSING')
  })
})

describe('recipe ingredient values', () => {
  async function ingredientData(
    prisma: ReturnType<typeof createCatalogClient>,
  ) {
    const food = await createFoodItem(prisma)
    const version = await createRecipeVersion(prisma)
    return (overrides: Partial<Prisma.RecipeIngredientUncheckedCreateInput>) =>
      ({
        recipeVersionId: version.id,
        localId: `item-${randomUUID()}`,
        position: 0,
        foodKey: food.foodKey,
        foodRevision: food.revision,
        grams: 100,
        form: 'RAW',
        role: 'MAIN',
        ...overrides,
      }) satisfies Prisma.RecipeIngredientUncheckedCreateInput
  }

  test.each<
    [string, Partial<Prisma.RecipeIngredientUncheckedCreateInput>, string]
  >([
    ['negative grams', { grams: -1 }, 'recipe_ingredient_grams_range'],
    ['more than 5000 g', { grams: 5001 }, 'recipe_ingredient_grams_range'],
    [
      'a yield factor on cooked grams',
      { form: 'COOKED', yieldFactor: 2.8, yieldBasis: 'raw to cooked mass' },
      'recipe_ingredient_yield',
    ],
    [
      'a yield factor on canned grams',
      { form: 'CANNED_DRAINED', yieldFactor: 1.2, yieldBasis: 'drained' },
      'recipe_ingredient_yield',
    ],
    [
      'a yield factor without its basis',
      { yieldFactor: 2.8 },
      'recipe_ingredient_yield',
    ],
    [
      'a yield basis without a factor',
      { yieldBasis: 'raw to cooked mass' },
      'recipe_ingredient_yield',
    ],
    [
      'a yield factor below 0.05',
      { yieldFactor: 0.04, yieldBasis: 'raw to cooked mass' },
      'recipe_ingredient_yield',
    ],
    [
      'a yield factor above 10',
      { yieldFactor: 10.5, yieldBasis: 'raw to cooked mass' },
      'recipe_ingredient_yield',
    ],
    [
      'a display amount without a unit',
      { displayAmount: 2 },
      'recipe_ingredient_display',
    ],
    [
      'a local id with capitals',
      { localId: 'Chicken Breast' },
      'recipe_ingredient_local_id_format',
    ],
  ])('rejects %s', async (_name, overrides, constraint) => {
    const prisma = createCatalogClient()
    const build = await ingredientData(prisma)

    await expect(
      prisma.recipeIngredient.create({ data: build(overrides) }),
    ).rejects.toThrow(new RegExp(constraint))
  })

  test('accepts a yield factor on raw grams', async () => {
    const prisma = createCatalogClient()
    const build = await ingredientData(prisma)

    const created = await prisma.recipeIngredient.create({
      data: build({ yieldFactor: 2.8, yieldBasis: 'raw to cooked mass' }),
    })

    expect(created.yieldFactor?.toNumber()).toBe(2.8)
  })

  test('refuses an ingredient that points at a food revision that does not exist', async () => {
    const prisma = createCatalogClient()
    const build = await ingredientData(prisma)

    await expect(
      prisma.recipeIngredient.create({ data: build({ foodRevision: 99 }) }),
    ).rejects.toThrow()
  })

  test('refuses to delete a food revision that a recipe uses', async () => {
    const prisma = createCatalogClient()
    const { food } = await createDraftVersionWithContent(prisma)

    await expect(
      prisma.foodItem.delete({
        where: {
          foodKey_revision: { foodKey: food.foodKey, revision: food.revision },
        },
      }),
    ).rejects.toThrow()
  })
})

describe('other recipe rows', () => {
  test('refuses a safety temperature outside the cooking range', async () => {
    const prisma = createCatalogClient()
    const { ingredient } = await createDraftVersionWithContent(prisma)

    await expect(
      prisma.recipeSafety.update({
        where: { ingredientId: ingredient.id },
        data: { minInternalTempF: 90 },
      }),
    ).rejects.toThrow(/recipe_safety_temperature_range/)
  })

  test('refuses a swap ratio of zero', async () => {
    const prisma = createCatalogClient()
    const { ingredient } = await createDraftVersionWithContent(prisma)

    await expect(
      prisma.recipeSwap.updateMany({
        where: { ingredientId: ingredient.id },
        data: { ratio: 0 },
      }),
    ).rejects.toThrow(/recipe_swap_ratio_range/)
  })

  test('refuses a step with a duration above a day', async () => {
    const prisma = createCatalogClient()
    const { step } = await createDraftVersionWithContent(prisma)

    await expect(
      prisma.recipeStep.update({
        where: { id: step.id },
        data: { durationMinutes: 1441 },
      }),
    ).rejects.toThrow(/recipe_step_duration_range/)
  })

  test('refuses a language that is not a language tag', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)

    await expect(
      prisma.recipeTranslation.create({
        data: {
          recipeVersionId: version.id,
          language: 'English',
          title: 'Dish',
          summary: 'A dish',
        },
      }),
    ).rejects.toThrow(/recipe_translation_language_format/)
  })

  test('refuses a component yield of zero grams', async () => {
    const prisma = createCatalogClient()
    const derived = await createFoodItem(prisma)
    const version = await createRecipeVersion(prisma)

    await expect(
      prisma.componentYield.create({
        data: {
          recipeVersionId: version.id,
          finishedMassG: 0,
          derivedFoodKey: derived.foodKey,
        },
      }),
    ).rejects.toThrow(/component_yield_mass_range/)
  })
})
