import { describe, expect, test } from 'vitest'

import { Prisma } from '../../src/generated/prisma/client.js'
import {
  LEFTOVER_CATEGORIES,
  LEFTOVER_SOURCES,
  RECIPE_STRUCTURES,
  RECIPE_TECHNIQUES,
  type LeftoverCategory,
} from '../../src/catalog/constants.js'
import {
  createCatalogClient,
  createRecipeVersion,
  reviewRecipeVersion,
  VALID_CLASSIFICATION,
  validLeftovers,
} from '../support/catalog.js'

const categories = Object.keys(LEFTOVER_CATEGORIES) as LeftoverCategory[]

type VersionOverrides = Partial<Prisma.RecipeVersionUncheckedCreateInput>

async function rejects(overrides: VersionOverrides, constraint: string) {
  const prisma = createCatalogClient()
  await expect(createRecipeVersion(prisma, overrides)).rejects.toThrow(
    new RegExp(constraint),
  )
}

describe('servings bounds and portioning of a recipe version', () => {
  test('stores the mode and the bounds', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma, {
      servings: 4,
      servingsMin: 2,
      servingsMax: 8,
      portioningMode: 'WHOLE_DISH',
    })

    expect(version.servingsMin).toBe(2)
    expect(version.servingsMax).toBe(8)
    expect(version.portioningMode).toBe('WHOLE_DISH')
  })

  test.each<[string, VersionOverrides]>([
    ['a minimum above the base servings', { servings: 2, servingsMin: 3 }],
    ['a maximum below the base servings', { servings: 4, servingsMax: 3 }],
    ['a minimum of zero', { servingsMin: 0 }],
    ['a maximum above 24', { servings: 2, servingsMax: 25 }],
  ])('refuses %s', async (_name, overrides) => {
    await rejects(overrides, 'recipe_version_servings_bounds')
  })

  test('accepts equal minimum, base and maximum', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma, {
      servings: 1,
      servingsMin: 1,
      servingsMax: 1,
    })

    expect(version.servingsMax).toBe(1)
  })
})

describe('editorial classification', () => {
  test.each(RECIPE_TECHNIQUES)(
    'accepts the technique %s',
    async (technique) => {
      const prisma = createCatalogClient()

      const version = await createRecipeVersion(prisma, {
        classification: { ...VALID_CLASSIFICATION, technique },
      })

      expect(version.classification).toMatchObject({ technique })
    },
  )

  test.each(RECIPE_STRUCTURES)(
    'accepts the structure %s',
    async (structure) => {
      const prisma = createCatalogClient()

      const version = await createRecipeVersion(prisma, {
        classification: { ...VALID_CLASSIFICATION, structure },
      })

      expect(version.classification).toMatchObject({ structure })
    },
  )

  test('allows a draft without a classification', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma)

    expect(version.classification).toBeNull()
  })

  test.each<[string, Prisma.InputJsonValue]>([
    ['an array', []],
    ['a string', 'STIR_FRY'],
    ['a missing key', { ...VALID_CLASSIFICATION, culinaryFamily: undefined }],
    ['an extra key', { ...VALID_CLASSIFICATION, spice: 'hot' }],
    ['another schema version', { ...VALID_CLASSIFICATION, schemaVersion: 2 }],
    [
      'a string schema version',
      { ...VALID_CLASSIFICATION, schemaVersion: '1' },
    ],
    ['an unknown technique', { ...VALID_CLASSIFICATION, technique: 'GRILL' }],
    [
      'a lowercase technique',
      { ...VALID_CLASSIFICATION, technique: 'stir_fry' },
    ],
    ['an unknown structure', { ...VALID_CLASSIFICATION, structure: 'SOUFFLE' }],
    ['a numeric flavor base', { ...VALID_CLASSIFICATION, flavorBase: 5 }],
    [
      'a flavor base with spaces',
      { ...VALID_CLASSIFICATION, flavorBase: 'soy ginger' },
    ],
    [
      'a flavor base with capitals',
      { ...VALID_CLASSIFICATION, flavorBase: 'Soy-Ginger' },
    ],
    [
      'a flavor base with a leading dash',
      { ...VALID_CLASSIFICATION, flavorBase: '-soy' },
    ],
    [
      'a flavor base of 41 characters',
      { ...VALID_CLASSIFICATION, flavorBase: 'a'.repeat(41) },
    ],
    [
      'an empty culinary family',
      { ...VALID_CLASSIFICATION, culinaryFamily: '' },
    ],
  ])('refuses %s', async (_name, classification) => {
    await rejects({ classification }, 'recipe_version_classification_valid')
  })

  test('accepts a flavor base of exactly 40 characters', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma, {
      classification: { ...VALID_CLASSIFICATION, flavorBase: 'a'.repeat(40) },
    })

    expect(version.classification).toBeTruthy()
  })

  test('refuses a stored JSON null classification', async () => {
    const prisma = createCatalogClient()

    await expect(
      createRecipeVersion(prisma, { classification: Prisma.JsonNull }),
    ).rejects.toThrow(/recipe_version_classification_valid/)
  })

  test('a reviewed version needs a classification', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: {
          status: 'REVIEWED',
          reviewedBy: 'tester',
          reviewedAt: new Date(),
          computed: {},
          inputHash: 'hash',
        },
      }),
    ).rejects.toThrow(/recipe_version_classification_required/)
  })
})

describe('leftovers of a recipe version', () => {
  test('is optional', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma)

    expect(version.leftovers).toBeNull()
  })

  test.each(categories)(
    'accepts one day and the source maximum for %s',
    async (category) => {
      const prisma = createCatalogClient()
      const { freezerMonthsMax } = LEFTOVER_CATEGORIES[category]

      const shortest = await createRecipeVersion(prisma, {
        leftovers: validLeftovers(category, {
          fridgeDays: 1,
          freezerMonths: freezerMonthsMax ? 1 : null,
        }),
      })
      const longest = await createRecipeVersion(prisma, {
        leftovers: validLeftovers(category),
      })

      expect(shortest.leftovers).toBeTruthy()
      expect(longest.leftovers).toBeTruthy()
    },
  )

  test.each(categories)(
    'refuses fridge days above the source maximum of %s',
    async (category) => {
      const { fridgeDaysMax } = LEFTOVER_CATEGORIES[category]

      await rejects(
        {
          leftovers: validLeftovers(category, {
            fridgeDays: fridgeDaysMax + 1,
          }),
        },
        'recipe_version_leftovers_valid',
      )
    },
  )

  test.each(categories)('refuses zero fridge days for %s', async (category) => {
    await rejects(
      { leftovers: validLeftovers(category, { fridgeDays: 0 }) },
      'recipe_version_leftovers_valid',
    )
  })

  test.each(
    categories.filter(
      (category) => LEFTOVER_CATEGORIES[category].freezerMonthsMax,
    ),
  )(
    'refuses freezer months above the source maximum of %s',
    async (category) => {
      const { freezerMonthsMax } = LEFTOVER_CATEGORIES[category]

      await rejects(
        {
          leftovers: validLeftovers(category, {
            freezerMonths: (freezerMonthsMax ?? 0) + 1,
          }),
        },
        'recipe_version_leftovers_valid',
      )
    },
  )

  test.each(
    categories.filter(
      (category) => LEFTOVER_CATEGORIES[category].freezerMonthsMax,
    ),
  )('refuses zero and missing freezer months for %s', async (category) => {
    await rejects(
      { leftovers: validLeftovers(category, { freezerMonths: 0 }) },
      'recipe_version_leftovers_valid',
    )
    await rejects(
      { leftovers: validLeftovers(category, { freezerMonths: null }) },
      'recipe_version_leftovers_valid',
    )
  })

  test.each(
    categories.filter(
      (category) => !LEFTOVER_CATEGORIES[category].freezerMonthsMax,
    ),
  )(
    'refuses a freezer value for %s, which the chart says does not freeze',
    async (category) => {
      await rejects(
        { leftovers: validLeftovers(category, { freezerMonths: 1 }) },
        'recipe_version_leftovers_valid',
      )
    },
  )

  test.each<[string, Prisma.InputJsonObject]>([
    ['an unknown category', { category: 'SUSHI' }],
    ['a lowercase category', { category: 'pizza' }],
    ['a reheat temperature of 164', { reheatMinInternalTempF: 164 }],
    ['a reheat temperature of 213', { reheatMinInternalTempF: 213 }],
    ['a reheat temperature of 1000', { reheatMinInternalTempF: 1000 }],
    ['a reheat temperature as a string', { reheatMinInternalTempF: '165' }],
    ['a negative number of days', { fridgeDays: -3 }],
    ['a fractional number of days', { fridgeDays: 3.5 }],
    ['days as a string', { fridgeDays: '3' }],
    ['freezer months as a string', { freezerMonths: '3' }],
    ['a fractional number of freezer months', { freezerMonths: 2.5 }],
    ['another schema version', { schemaVersion: 2 }],
    ['an extra key', { note: 'tasty' }],
    [
      'a source with an extra key',
      { source: { ...LEFTOVER_SOURCES.FSIS_LEFTOVERS, page: 1 } },
    ],
    [
      'a source over plain http',
      {
        source: {
          ...LEFTOVER_SOURCES.FSIS_LEFTOVERS,
          url: 'http://example.com',
        },
      },
    ],
    [
      'a source address with a space',
      {
        source: {
          ...LEFTOVER_SOURCES.FSIS_LEFTOVERS,
          url: 'https://example.com/a b',
        },
      },
    ],
    [
      'a source address with a line break',
      {
        source: {
          ...LEFTOVER_SOURCES.FSIS_LEFTOVERS,
          url: 'https://example.com/a\nb',
        },
      },
    ],
    [
      'a source without a name',
      { source: { ...LEFTOVER_SOURCES.FSIS_LEFTOVERS, name: ' ' } },
    ],
    [
      'a source date that is not a date',
      {
        source: {
          ...LEFTOVER_SOURCES.FSIS_LEFTOVERS,
          retrievedOn: 'yesterday',
        },
      },
    ],
    [
      'a source date in month 13',
      {
        source: {
          ...LEFTOVER_SOURCES.FSIS_LEFTOVERS,
          retrievedOn: '2026-13-01',
        },
      },
    ],
    [
      'a source date on day 32',
      {
        source: {
          ...LEFTOVER_SOURCES.FSIS_LEFTOVERS,
          retrievedOn: '2026-01-32',
        },
      },
    ],
    ['a huge number of days', { fridgeDays: 99999999999 }],
  ])('refuses %s', async (_name, overrides) => {
    await rejects(
      { leftovers: validLeftovers('GENERAL_LEFTOVERS', overrides) },
      'recipe_version_leftovers_valid',
    )
  })

  test('refuses a missing source', async () => {
    const { source: _source, ...withoutSource } = validLeftovers('PIZZA')

    await rejects(
      { leftovers: withoutSource },
      'recipe_version_leftovers_valid',
    )
  })

  test.each<[string, Prisma.InputJsonValue]>([
    ['an array', []],
    ['a string', 'GENERAL_LEFTOVERS'],
    ['a number', 3],
  ])('refuses %s instead of an object', async (_name, leftovers) => {
    await rejects({ leftovers }, 'recipe_version_leftovers_valid')
  })

  test('refuses a stored JSON null, which is not the same as no value', async () => {
    const prisma = createCatalogClient()

    await expect(
      createRecipeVersion(prisma, { leftovers: Prisma.JsonNull }),
    ).rejects.toThrow(/recipe_version_leftovers_valid/)
  })

  test('a meal prep recipe needs leftovers', async () => {
    await rejects({ mealPrep: true }, 'recipe_version_meal_prep_has_leftovers')
  })

  test('a meal prep recipe with leftovers is accepted', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma, {
      mealPrep: true,
      leftovers: validLeftovers('SOUP_STEW'),
    })

    expect(version.mealPrep).toBe(true)
  })

  test('leftovers without the meal prep flag are accepted', async () => {
    const prisma = createCatalogClient()

    const version = await createRecipeVersion(prisma, {
      mealPrep: false,
      leftovers: validLeftovers('PIZZA'),
    })

    expect(version.mealPrep).toBe(false)
  })

  test('refuses to switch meal prep on without leftovers in a draft', async () => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)

    await expect(
      prisma.recipeVersion.update({
        where: { id: version.id },
        data: { mealPrep: true },
      }),
    ).rejects.toThrow(/recipe_version_meal_prep_has_leftovers/)
  })
})

describe('the new fields after review', () => {
  test.each<[string, VersionOverrides]>([
    ['the portioning mode', { portioningMode: 'WHOLE_DISH' }],
    ['the minimum servings', { servings: 2, servingsMin: 2 }],
    ['the maximum servings', { servingsMax: 8 }],
    ['the family-friendly flag', { familyFriendly: true }],
    ['the meal prep flag', { mealPrep: true }],
    [
      'the meal prep flag with leftovers',
      { mealPrep: true, leftovers: validLeftovers('SOUP_STEW') },
    ],
    [
      'the classification',
      { classification: { ...VALID_CLASSIFICATION, technique: 'BAKE' } },
    ],
    ['the leftovers', { leftovers: validLeftovers('PIZZA') }],
  ])('refuses to change %s of a reviewed version', async (_name, data) => {
    const prisma = createCatalogClient()
    const version = await createRecipeVersion(prisma)
    await reviewRecipeVersion(prisma, version.id)

    await expect(
      prisma.recipeVersion.update({ where: { id: version.id }, data }),
    ).rejects.toThrow(/cannot change; create a new revision/)
  })
})
