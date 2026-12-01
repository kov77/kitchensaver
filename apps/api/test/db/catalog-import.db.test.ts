import { randomBytes } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import { loadFoodRecords } from '../../src/catalog/food-dataset.js'
import { importFoods } from '../../src/catalog/food-import.js'
import type { FoodRecord } from '../../src/catalog/food-record.schema.js'
import { createCatalogClient, reviewFood } from '../support/catalog.js'

const dataset = loadFoodRecords(
  new URL('../../../../data/foods/foods.json', import.meta.url),
)

function isolated(records: readonly FoodRecord[]) {
  const tag = randomBytes(4).toString('hex')
  return records.map((record) => ({
    ...record,
    key: `${record.key}-${tag}`,
  }))
}

function recordNamed(records: readonly FoodRecord[], c0Key: string) {
  const found = records.find((record) => record.c0Key === c0Key)
  if (!found) throw new Error(`Missing record ${c0Key}`)
  return found
}

describe('importing the committed USDA dataset', () => {
  test('every record passes the database constraints', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)

    const report = await importFoods(prisma, records)

    expect(report.created).toHaveLength(dataset.length)
    expect(report.conflicts).toEqual([])
    const stored = await prisma.foodItem.findMany({
      where: { foodKey: { in: records.map(({ key }) => key) } },
    })
    expect(stored).toHaveLength(dataset.length)
    expect(stored.every(({ status }) => status === 'DRAFT')).toBe(true)
  })

  test('stores every unit weight as confirmed with its source', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)

    const weights = await prisma.foodUnitWeight.findMany({
      where: { foodKey: { in: records.map(({ key }) => key) } },
    })

    expect(weights).toHaveLength(
      dataset.reduce((sum, { unitWeights }) => sum + unitWeights.length, 0),
    )
    expect(
      weights.every(
        ({ status, source, gramsPerUnit }) =>
          status === 'CONFIRMED' &&
          Boolean(source) &&
          (gramsPerUnit?.toNumber() ?? 0) > 0,
      ),
    ).toBe(true)
  })

  test('gives the egg and the garlic clove their USDA weights', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const egg = recordNamed(records, 'egg')
    const garlic = recordNamed(records, 'garlic')

    const large = await prisma.foodUnitWeight.findFirstOrThrow({
      where: { foodKey: egg.key, unit: 'large' },
    })
    const clove = await prisma.foodUnitWeight.findFirstOrThrow({
      where: { foodKey: garlic.key, unit: 'clove' },
    })

    expect(large.gramsPerUnit?.toNumber()).toBe(50)
    expect(clove.gramsPerUnit?.toNumber()).toBe(3)
  })

  test('keeps the possible allergens of an unknown composition', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const soySauce = recordNamed(records, 'soy_sauce')

    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: soySauce.key, revision: 1 } },
    })

    expect(stored.allergenKnowledge).toBe('UNKNOWN')
    expect(stored.unknownReason).toBe('BRAND_DEPENDENT')
    expect(stored.allergens).toEqual([])
    expect(stored.possibleAllergens).toEqual([
      { code: 'SOY', basis: 'TYPICAL_FORMULATION' },
      { code: 'WHEAT', basis: 'TYPICAL_FORMULATION' },
    ])
  })

  test('an estimate says so in the source and in every nutrient derivation', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const mango = recordNamed(records, 'mango')

    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: mango.key, revision: 1 } },
    })

    expect(stored.sourceDescription).toMatch(/^Estimate from a similar product/)
    expect(stored.kcalDerivation).toMatch(/^Estimate from the similar product/)
    expect(stored.fatDerivation).toMatch(/^Estimate from the similar product/)
  })

  test('stores the Atwater energy of a Foundation food with its derivation', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const beans = recordNamed(records, 'black_beans')

    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: beans.key, revision: 1 } },
    })

    expect(stored.kcalPer100g?.toNumber()).toBeGreaterThan(100)
    expect(stored.kcalDerivation).toMatch(/Atwater/)
  })

  test('adds an English alias for every food', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)

    const aliases = await prisma.foodAlias.count({
      where: { foodKey: { in: records.map(({ key }) => key) } },
    })

    expect(aliases).toBe(dataset.length)
  })
})

describe('importing the same records again', () => {
  test('changes nothing', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)

    const second = await importFoods(prisma, records)

    expect(second.created).toEqual([])
    expect(second.updated).toEqual([])
    expect(second.conflicts).toEqual([])
    expect(second.unchanged).toHaveLength(dataset.length)
  })

  test('updates a draft whose value changed', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const butter = recordNamed(records, 'butter')
    const changed = {
      ...butter,
      nutrients: {
        ...butter.nutrients,
        energyKcal: { ...butter.nutrients.energyKcal, amount: 700 },
      },
    }

    const report = await importFoods(prisma, [changed], { updateDrafts: true })

    expect(report.updated).toEqual([butter.key])
    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: butter.key, revision: 1 } },
    })
    expect(stored.kcalPer100g?.toNumber()).toBe(700)
  })

  test('leaves a changed draft alone unless drafts may be updated, and names the fields', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const miso = recordNamed(records, 'miso')
    const corrected = {
      ...miso,
      allergenMetadata: {
        status: 'UNKNOWN' as const,
        reason: 'BRAND_DEPENDENT' as const,
        possibleAllergens: [
          { code: 'SOY' as const, basis: 'TYPICAL_FORMULATION' as const },
          { code: 'WHEAT' as const, basis: 'INGREDIENT_NAME' as const },
        ],
      },
    }

    const report = await importFoods(prisma, [corrected])

    expect(report.updated).toEqual([])
    expect(report.changedDrafts).toEqual([
      { key: miso.key, revision: 1, fields: ['possibleAllergens'] },
    ])
    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: miso.key, revision: 1 } },
    })
    expect(stored.possibleAllergens).toEqual(
      miso.allergenMetadata.status === 'UNKNOWN'
        ? miso.allergenMetadata.possibleAllergens
        : [],
    )
  })

  test('a value that sits exactly between two stored digits does not look changed', async () => {
    const prisma = createCatalogClient()
    const [first] = isolated(dataset)
    if (!first) throw new Error('The dataset is empty')
    const record: FoodRecord = {
      ...first,
      nutrients: {
        ...first.nutrients,
        carbsG: { amount: 20.0005, derivation: null, samples: null },
        fatG: { amount: 1.2345, derivation: null, samples: null },
      },
    }
    await importFoods(prisma, [record])

    const second = await importFoods(prisma, [record])

    expect(second.unchanged).toEqual([record.key])
    expect(second.changedDrafts).toEqual([])
    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: record.key, revision: 1 } },
    })
    expect(stored.carbsGPer100g?.toNumber()).toBe(20.001)
    expect(stored.fatGPer100g?.toNumber()).toBe(1.235)
  })

  test('keeps the selection note of a food in the stored source description', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const cheddar = recordNamed(records, 'cheddar')

    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: cheddar.key, revision: 1 } },
    })

    expect(stored.sourceDescription).toContain('Selection note:')
  })

  test('reports a conflict instead of changing a reviewed food', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const butter = recordNamed(records, 'butter')
    await reviewFood(prisma, { foodKey: butter.key, revision: 1 })
    const changed = {
      ...butter,
      nutrients: {
        ...butter.nutrients,
        energyKcal: { ...butter.nutrients.energyKcal, amount: 700 },
      },
    }

    const report = await importFoods(prisma, [changed])

    expect(report.conflicts).toEqual([
      { key: butter.key, revision: 1, status: 'REVIEWED' },
    ])
    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: butter.key, revision: 1 } },
    })
    expect(stored.kcalPer100g?.toNumber()).not.toBe(700)
  })

  test('leaves a reviewed food alone when nothing changed', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const butter = recordNamed(records, 'butter')
    await reviewFood(prisma, { foodKey: butter.key, revision: 1 })

    const report = await importFoods(prisma, [butter])

    expect(report.unchanged).toEqual([butter.key])
    expect(report.conflicts).toEqual([])
  })

  test('a corrected value becomes a new revision next to the old one', async () => {
    const prisma = createCatalogClient()
    const records = isolated(dataset)
    await importFoods(prisma, records)
    const butter = recordNamed(records, 'butter')
    await reviewFood(prisma, { foodKey: butter.key, revision: 1 })

    const report = await importFoods(prisma, [
      {
        ...butter,
        revision: 2,
        nutrients: {
          ...butter.nutrients,
          energyKcal: { ...butter.nutrients.energyKcal, amount: 700 },
        },
      },
    ])

    expect(report.created).toEqual([butter.key])
    const revisions = await prisma.foodItem.findMany({
      where: { foodKey: butter.key },
      orderBy: { revision: 'asc' },
    })
    expect(revisions.map(({ revision }) => revision)).toEqual([1, 2])
  })

  test('keeps a missing nutrient as a missing value', async () => {
    const prisma = createCatalogClient()
    const [first] = isolated(dataset)
    if (!first) throw new Error('The dataset is empty')
    const record: FoodRecord = {
      ...first,
      nutrients: {
        ...first.nutrients,
        fatG: { amount: null, derivation: null, samples: null },
      },
    }

    await importFoods(prisma, [record])

    const stored = await prisma.foodItem.findUniqueOrThrow({
      where: { foodKey_revision: { foodKey: record.key, revision: 1 } },
    })
    expect(stored.fatGPer100g).toBeNull()
  })
})
