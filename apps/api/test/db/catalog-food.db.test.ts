import {
  ALLERGEN_CODES,
  POSSIBLE_ALLERGEN_BASES,
} from '@kitchensaver/nutrition'
import { describe, expect, test } from 'vitest'

import { Prisma } from '../../src/generated/prisma/client.js'
import {
  createCatalogClient,
  createFoodItem,
  isStillWaiting,
  openTransaction,
  reviewFood,
  uniqueFoodKey,
} from '../support/catalog.js'

type FoodOverrides = Partial<Prisma.FoodItemUncheckedCreateInput>

describe('food item values', () => {
  test('stores a complete food with its provenance', async () => {
    const prisma = createCatalogClient()

    const food = await createFoodItem(prisma)

    expect(food.status).toBe('DRAFT')
    expect(food.kcalPer100g?.toNumber()).toBe(100)
    expect(food.kcalDerivation).toBe('Reported by the source')
  })

  test('keeps a missing nutrient as null and not as zero', async () => {
    const prisma = createCatalogClient()

    const food = await createFoodItem(prisma, {
      proteinGPer100g: null,
      proteinDerivation: 'Not reported by the source',
    })

    expect(food.proteinGPer100g).toBeNull()
    expect(food.fatGPer100g?.toNumber()).toBe(5)
  })

  test.each<[string, FoodOverrides, string]>([
    ['negative energy', { kcalPer100g: -1 }, 'food_item_nutrient_ranges'],
    ['energy above 900', { kcalPer100g: 901 }, 'food_item_nutrient_ranges'],
    [
      'protein above 100 g',
      { proteinGPer100g: 101 },
      'food_item_nutrient_ranges',
    ],
    [
      'macros above 101 g together',
      { proteinGPer100g: 50, fatGPer100g: 40, carbsGPer100g: 12 },
      'food_item_nutrient_ranges',
    ],
    ['zero samples', { kcalSamples: 0 }, 'food_item_nutrient_provenance'],
    [
      'an empty derivation',
      { kcalDerivation: ' ' },
      'food_item_nutrient_provenance',
    ],
    ['revision zero', { revision: 0 }, 'food_item_revision_positive'],
    ['an empty food group', { foodGroup: ' ' }, 'food_item_texts_not_empty'],
    [
      'a USDA source without an external id',
      { sourceExternalId: null },
      'food_item_usda_source_complete',
    ],
    ['a zero density', { densityGPerMl: 0 }, 'food_item_density_positive'],
  ])('rejects %s', async (_name, overrides, constraint) => {
    const prisma = createCatalogClient()

    await expect(createFoodItem(prisma, overrides)).rejects.toThrow(constraint)
  })

  test('accepts macros that add up to exactly 101 g', async () => {
    const prisma = createCatalogClient()

    const food = await createFoodItem(prisma, {
      proteinGPer100g: 50,
      fatGPer100g: 40,
      carbsGPer100g: 11,
    })

    expect(food.status).toBe('DRAFT')
  })

  test('rejects a food key that is not a lowercase food key', async () => {
    const prisma = createCatalogClient()

    await expect(
      prisma.food.create({ data: { key: 'Food:Bad Key' } }),
    ).rejects.toThrow('food_key_format')
  })
})

describe('food item guards against missing data', () => {
  test.each([
    'allergens',
    'mayContain',
    'otherAllergenLabels',
    'glutenSources',
  ])('refuses a missing list in %s', async (column) => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)

    await expect(
      prisma.$executeRaw`UPDATE "food_item" SET ${Prisma.raw(`"${column}"`)} = NULL WHERE "foodKey" = ${food.foodKey}`,
    ).rejects.toThrow(/food_item_lists_present/)
  })

  test.each([
    ['kcal', { kcalPer100g: null, kcalSamples: 3 }],
    ['protein', { proteinGPer100g: null, proteinSamples: 3 }],
    ['fat', { fatGPer100g: null, fatSamples: 3 }],
    ['carbs', { carbsGPer100g: null, carbsSamples: 3 }],
  ] satisfies [string, FoodOverrides][])(
    'refuses samples without a %s value',
    async (_name, overrides) => {
      const prisma = createCatalogClient()

      await expect(createFoodItem(prisma, overrides)).rejects.toThrow(
        /food_item_samples_need_value/,
      )
    },
  )

  test.each(['REVIEWED', 'PUBLISHED', 'RETIRED'] as const)(
    'refuses to create a food directly as %s',
    async (status) => {
      const prisma = createCatalogClient()

      await expect(
        createFoodItem(prisma, {
          status,
          reviewedBy: 'tester',
          reviewedAt: new Date(),
          retiredAt: status === 'RETIRED' ? new Date() : null,
          retiredReason: status === 'RETIRED' ? 'QUALITY' : null,
        }),
      ).rejects.toThrow(/must start as DRAFT/)
    },
  )
})

describe('allergen knowledge of a food', () => {
  test('a known food needs the evidence', async () => {
    const prisma = createCatalogClient()

    await expect(
      createFoodItem(prisma, { allergenEvidence: null }),
    ).rejects.toThrow('food_item_allergen_knowledge')
  })

  test('a known food cannot carry a reason for unknown composition', async () => {
    const prisma = createCatalogClient()

    await expect(
      createFoodItem(prisma, { unknownReason: 'DATA_GAP' }),
    ).rejects.toThrow('food_item_allergen_knowledge')
  })

  test('a known food cannot list possible allergens', async () => {
    const prisma = createCatalogClient()

    await expect(
      createFoodItem(prisma, {
        possibleAllergens: [{ code: 'SOY', basis: 'TYPICAL_FORMULATION' }],
      }),
    ).rejects.toThrow('food_item_allergen_knowledge')
  })

  test('an unknown food needs the reason and no evidence', async () => {
    const prisma = createCatalogClient()

    const food = await createFoodItem(prisma, {
      allergenKnowledge: 'UNKNOWN',
      allergenEvidence: null,
      unknownReason: 'BRAND_DEPENDENT',
      possibleAllergens: [{ code: 'SOY', basis: 'TYPICAL_FORMULATION' }],
    })

    expect(food.unknownReason).toBe('BRAND_DEPENDENT')
    await expect(
      createFoodItem(prisma, {
        allergenKnowledge: 'UNKNOWN',
        allergenEvidence: null,
      }),
    ).rejects.toThrow('food_item_allergen_knowledge')
  })

  test('an unknown food cannot also claim confirmed allergens', async () => {
    const prisma = createCatalogClient()

    await expect(
      createFoodItem(prisma, {
        allergenKnowledge: 'UNKNOWN',
        allergenEvidence: null,
        unknownReason: 'DATA_GAP',
        allergens: ['SOY'],
      }),
    ).rejects.toThrow('food_item_allergen_knowledge')
  })

  test.each(ALLERGEN_CODES)(
    'accepts the allergen code %s as a possible allergen',
    async (code) => {
      const prisma = createCatalogClient()

      const food = await createFoodItem(prisma, {
        allergenKnowledge: 'UNKNOWN',
        allergenEvidence: null,
        unknownReason: 'DATA_GAP',
        possibleAllergens: [{ code, basis: 'INGREDIENT_NAME' }],
      })

      expect(food.possibleAllergens).toEqual([
        { code, basis: 'INGREDIENT_NAME' },
      ])
    },
  )

  test.each(POSSIBLE_ALLERGEN_BASES)('accepts the basis %s', async (basis) => {
    const prisma = createCatalogClient()

    const food = await createFoodItem(prisma, {
      allergenKnowledge: 'UNKNOWN',
      allergenEvidence: null,
      unknownReason: 'DATA_GAP',
      possibleAllergens: [{ code: 'MILK', basis }],
    })

    expect(food.possibleAllergens).toEqual([{ code: 'MILK', basis }])
  })

  test.each<[string, Prisma.InputJsonValue]>([
    ['an object instead of a list', { code: 'SOY', basis: 'INGREDIENT_NAME' }],
    ['a string instead of a list', 'SOY'],
    ['a plain code instead of an object', ['SOY']],
    ['a missing basis', [{ code: 'SOY' }]],
    [
      'an extra key',
      [{ code: 'SOY', basis: 'INGREDIENT_NAME', note: 'typical' }],
    ],
    ['an unknown code', [{ code: 'GLUTEN', basis: 'INGREDIENT_NAME' }]],
    ['a lowercase code', [{ code: 'soy', basis: 'INGREDIENT_NAME' }]],
    ['an unknown basis', [{ code: 'SOY', basis: 'GUESS' }]],
    ['a numeric code', [{ code: 5, basis: 'INGREDIENT_NAME' }]],
    [
      'a repeated code',
      [
        { code: 'SOY', basis: 'INGREDIENT_NAME' },
        { code: 'SOY', basis: 'SIMILAR_PRODUCT' },
      ],
    ],
  ])('rejects possible allergens with %s', async (_name, possibleAllergens) => {
    const prisma = createCatalogClient()

    await expect(
      createFoodItem(prisma, {
        allergenKnowledge: 'UNKNOWN',
        allergenEvidence: null,
        unknownReason: 'DATA_GAP',
        possibleAllergens,
      }),
    ).rejects.toThrow('food_item_possible_allergens_valid')
  })

  test('a gluten status that was not assessed lists no sources', async () => {
    const prisma = createCatalogClient()

    await expect(
      createFoodItem(prisma, { glutenSources: ['WHEAT'] }),
    ).rejects.toThrow('food_item_gluten_sources')
  })

  test('a gluten status that was assessed may list sources', async () => {
    const prisma = createCatalogClient()

    const food = await createFoodItem(prisma, {
      glutenStatus: 'KNOWN',
      glutenSources: ['WHEAT', 'BARLEY'],
    })

    expect(food.glutenSources).toEqual(['WHEAT', 'BARLEY'])
  })
})

describe('food item lifecycle', () => {
  test('a draft may be edited freely and deleted', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    const key = { foodKey_revision: { foodKey: food.foodKey, revision: 1 } }

    await prisma.foodItem.update({
      where: key,
      data: { kcalPer100g: 120, foodGroup: 'fruit' },
    })
    await prisma.foodItem.delete({ where: key })

    expect(await prisma.foodItem.findUnique({ where: key })).toBeNull()
  })

  test('a reviewed food needs the reviewer', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)

    await expect(
      prisma.foodItem.update({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
        data: { status: 'REVIEWED' },
      }),
    ).rejects.toThrow('food_item_review')
  })

  test.each<[string, FoodOverrides]>([
    ['the energy', { kcalPer100g: 101 }],
    ['a nutrient derivation', { kcalDerivation: 'Edited later' }],
    ['the form', { form: 'COOKED' }],
    ['the allergens', { allergens: ['MILK'] }],
    ['the source', { sourceExternalId: '999' }],
    ['the density', { densityGPerMl: 1 }],
    ['the gluten status', { glutenStatus: 'UNKNOWN' }],
  ])('refuses to change %s of a reviewed food', async (_name, data) => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    await reviewFood(prisma, food)

    await expect(
      prisma.foodItem.update({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
        data,
      }),
    ).rejects.toThrow('cannot change; create a new revision')
  })

  test('refuses to change the possible allergens of a reviewed unknown food', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma, {
      allergenKnowledge: 'UNKNOWN',
      allergenEvidence: null,
      unknownReason: 'BRAND_DEPENDENT',
      possibleAllergens: [{ code: 'SOY', basis: 'TYPICAL_FORMULATION' }],
    })
    await reviewFood(prisma, food)

    await expect(
      prisma.foodItem.update({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
        data: { possibleAllergens: [] },
      }),
    ).rejects.toThrow('cannot change; create a new revision')
  })

  test('refuses to delete a reviewed food', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    await reviewFood(prisma, food)

    await expect(
      prisma.foodItem.delete({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
      }),
    ).rejects.toThrow('cannot be deleted')
  })

  test('moves forward to published and retires with a reason', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    const key = { foodKey_revision: { foodKey: food.foodKey, revision: 1 } }
    await reviewFood(prisma, food)

    const published = await prisma.foodItem.update({
      where: key,
      data: { status: 'PUBLISHED' },
    })
    const retired = await prisma.foodItem.update({
      where: key,
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SUPERSEDED',
      },
    })

    expect(published.status).toBe('PUBLISHED')
    expect(retired.retiredReason).toBe('SUPERSEDED')
  })

  test('refuses to retire without a reason', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    await reviewFood(prisma, food)

    await expect(
      prisma.foodItem.update({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
        data: { status: 'RETIRED' },
      }),
    ).rejects.toThrow('food_item_retirement')
  })

  test('refuses a reason without retiring', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    await reviewFood(prisma, food)

    await expect(
      prisma.foodItem.update({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
        data: { retiredReason: 'QUALITY', retiredAt: new Date() },
      }),
    ).rejects.toThrow('food_item_retirement')
  })

  test('refuses to move a reviewed food back to draft', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    const key = { foodKey_revision: { foodKey: food.foodKey, revision: 1 } }
    await reviewFood(prisma, food)

    await expect(
      prisma.foodItem.update({ where: key, data: { status: 'DRAFT' } }),
    ).rejects.toThrow('can only move forward')
  })

  test('refuses to publish a draft without the review step', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)

    await expect(
      prisma.foodItem.update({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
        data: {
          status: 'PUBLISHED',
          reviewedBy: 'tester',
          reviewedAt: new Date(),
        },
      }),
    ).rejects.toThrow('can only move forward')
  })

  test('refuses to move back from retired', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    const key = { foodKey_revision: { foodKey: food.foodKey, revision: 1 } }
    await reviewFood(prisma, food)
    await prisma.foodItem.update({
      where: key,
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'QUALITY',
      },
    })

    await expect(
      prisma.foodItem.update({
        where: key,
        data: { status: 'PUBLISHED', retiredAt: null, retiredReason: null },
      }),
    ).rejects.toThrow('can only move forward')
  })

  test('a correction is a new revision and the old one stays', async () => {
    const prisma = createCatalogClient()
    const foodKey = uniqueFoodKey('revisions')
    const first = await createFoodItem(prisma, { foodKey, revision: 1 })
    await reviewFood(prisma, first)

    const second = await createFoodItem(prisma, {
      foodKey,
      revision: 2,
      kcalPer100g: 110,
    })

    const revisions = await prisma.foodItem.findMany({
      where: { foodKey },
      orderBy: { revision: 'asc' },
    })
    expect(revisions.map(({ revision }) => revision)).toEqual([1, 2])
    expect(revisions[0]?.kcalPer100g?.toNumber()).toBe(100)
    expect(second.kcalPer100g?.toNumber()).toBe(110)
  })
})

describe('unit weights of a food', () => {
  test('a confirmed weight needs grams and a source', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    const base = { foodKey: food.foodKey, foodRevision: 1, unit: 'clove' }

    await expect(
      prisma.foodUnitWeight.create({
        data: { ...base, status: 'CONFIRMED', gramsPerUnit: 3 },
      }),
    ).rejects.toThrow('food_unit_weight_status_matches_grams')
    await expect(
      prisma.foodUnitWeight.create({
        data: { ...base, status: 'PENDING_SOURCE', gramsPerUnit: 3 },
      }),
    ).rejects.toThrow('food_unit_weight_status_matches_grams')
    await expect(
      prisma.foodUnitWeight.create({
        data: {
          ...base,
          unit: 'pinch',
          status: 'CONFIRMED',
          gramsPerUnit: null,
          source: 'USDA household measure',
        },
      }),
    ).rejects.toThrow('food_unit_weight_status_matches_grams')
    const pending = await prisma.foodUnitWeight.create({
      data: { ...base, status: 'PENDING_SOURCE' },
    })
    expect(pending.gramsPerUnit).toBeNull()
  })

  test('is editable on a draft food and frozen on a reviewed one', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    const weight = await prisma.foodUnitWeight.create({
      data: {
        foodKey: food.foodKey,
        foodRevision: 1,
        unit: 'clove',
        status: 'CONFIRMED',
        gramsPerUnit: 3,
        source: 'USDA household measure',
      },
    })
    await prisma.foodUnitWeight.update({
      where: { id: weight.id },
      data: { gramsPerUnit: 4 },
    })
    await reviewFood(prisma, food)

    await expect(
      prisma.foodUnitWeight.update({
        where: { id: weight.id },
        data: { gramsPerUnit: 5 },
      }),
    ).rejects.toThrow('cannot change; create a new revision')
    await expect(
      prisma.foodUnitWeight.delete({ where: { id: weight.id } }),
    ).rejects.toThrow('cannot change; create a new revision')
    await expect(
      prisma.foodUnitWeight.create({
        data: {
          foodKey: food.foodKey,
          foodRevision: 1,
          unit: 'slice',
          status: 'PENDING_SOURCE',
        },
      }),
    ).rejects.toThrow('cannot change; create a new revision')
  })
})

describe('unit weights and a food review in two sessions', () => {
  test('a unit weight cannot be added while another session reviews the food', async () => {
    const prisma = createCatalogClient()
    const otherSession = createCatalogClient()
    const food = await createFoodItem(prisma)
    const reviewing = openTransaction(otherSession, (transaction) =>
      transaction.foodItem.update({
        where: { foodKey_revision: { foodKey: food.foodKey, revision: 1 } },
        data: {
          status: 'REVIEWED',
          reviewedBy: 'tester',
          reviewedAt: new Date(),
        },
      }),
    )
    await reviewing.ready
    const adding = prisma.foodUnitWeight.create({
      data: {
        foodKey: food.foodKey,
        foodRevision: 1,
        unit: 'clove',
        status: 'PENDING_SOURCE',
      },
    })

    expect(await isStillWaiting(adding)).toBe(true)
    reviewing.release()
    await reviewing.finished

    await expect(adding).rejects.toThrow('cannot change; create a new revision')
    expect(
      await prisma.foodUnitWeight.count({ where: { foodKey: food.foodKey } }),
    ).toBe(0)
  })

  test('a review waits for a unit weight that another session is adding', async () => {
    const prisma = createCatalogClient()
    const otherSession = createCatalogClient()
    const food = await createFoodItem(prisma)
    const adding = openTransaction(otherSession, (transaction) =>
      transaction.foodUnitWeight.create({
        data: {
          foodKey: food.foodKey,
          foodRevision: 1,
          unit: 'clove',
          status: 'PENDING_SOURCE',
        },
      }),
    )
    await adding.ready
    const reviewing = reviewFood(prisma, food)

    expect(await isStillWaiting(reviewing)).toBe(true)
    adding.release()
    await adding.finished
    await reviewing

    expect(
      await prisma.foodUnitWeight.count({ where: { foodKey: food.foodKey } }),
    ).toBe(1)
  })
})

describe('food aliases', () => {
  test('stay editable after the food is reviewed', async () => {
    const prisma = createCatalogClient()
    const food = await createFoodItem(prisma)
    await reviewFood(prisma, food)

    const alias = await prisma.foodAlias.create({
      data: {
        foodKey: food.foodKey,
        language: 'en',
        term: 'Spring onion',
        normalizedKey: 'spring onion',
      },
    })

    expect(alias.language).toBe('en')
    await expect(
      prisma.foodAlias.create({
        data: {
          foodKey: food.foodKey,
          language: 'en',
          term: 'Spring onion',
          normalizedKey: 'spring onion',
        },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.foodAlias.create({
        data: {
          foodKey: food.foodKey,
          language: 'english',
          term: 'x',
          normalizedKey: 'x',
        },
      }),
    ).rejects.toThrow('food_alias_language_format')
  })
})
