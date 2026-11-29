import { readFileSync } from 'node:fs'

import { describe, expect, test } from 'vitest'

import { FOOD_STATES } from '@kitchensaver/nutrition'

import { loadFoodRecords } from './food-dataset.js'
import { foodRecordSchema, type FoodRecord } from './food-record.schema.js'

const DATA_DIRECTORY = new URL('../../../../data/foods/', import.meta.url)

const records = loadFoodRecords(new URL('foods.json', DATA_DIRECTORY))

const unresolved: { c0Key: string; reason: string }[] = JSON.parse(
  readFileSync(new URL('unresolved.json', DATA_DIRECTORY), 'utf8'),
)

function recordWith(changes: Record<string, unknown>) {
  const [first] = records
  return { ...first, ...changes }
}

function nutrientsWith(changes: Record<string, unknown>) {
  const [first] = records
  return { ...first?.nutrients, ...changes }
}

describe('the committed USDA food dataset', () => {
  test('passes the record schema', () => {
    expect(records.length).toBeGreaterThan(100)
  })

  test('has every ingredient of the C0 catalog exactly once, resolved or not', () => {
    const resolved = records.map(({ c0Key }) => c0Key)
    const open = unresolved.map(({ c0Key }) => c0Key)

    expect(new Set([...resolved, ...open]).size).toBe(171)
    expect(resolved.filter((key) => open.includes(key))).toEqual([])
  })

  test('every unresolved ingredient has a reason', () => {
    expect(unresolved.every(({ reason }) => reason.length > 20)).toBe(true)
  })

  test('uses only forms the engine knows', () => {
    expect(records.every(({ form }) => FOOD_STATES.includes(form))).toBe(true)
  })

  test('every estimate states its method, reason and basis record', () => {
    const estimates = records.filter(({ estimate }) => estimate !== null)

    expect(estimates.map(({ c0Key }) => c0Key).sort()).toEqual([
      'coleslaw',
      'lentils_yellow',
      'mango',
      'mustard_dijon',
      'salad_greens',
      'vinegar_rice',
    ])
    expect(
      estimates.every(
        ({ estimate, source }) =>
          estimate?.method === 'SIMILAR_PRODUCT' &&
          estimate.basisFdcId === source.fdcId,
      ),
    ).toBe(true)
  })

  test('a food whose energy comes from the Atwater factors says so in its derivation', () => {
    const atwater = records.filter(({ energyNote }) => energyNote !== null)

    expect(atwater.length).toBeGreaterThan(0)
    expect(
      atwater.every(({ nutrients }) =>
        nutrients.energyKcal.derivation?.includes('Atwater'),
      ),
    ).toBe(true)
  })

  test('whole foods are known, every other food has unknown composition', () => {
    expect(
      records.every(({ composition, allergenMetadata }) =>
        composition === 'W'
          ? allergenMetadata.status === 'KNOWN'
          : allergenMetadata.status === 'UNKNOWN',
      ),
    ).toBe(true)
  })

  test('has no missing energy', () => {
    expect(
      records.filter(({ nutrients }) => nutrients.energyKcal.amount === null),
    ).toEqual([])
  })

  test('never claims a possible allergen as a confirmed one', () => {
    expect(
      records.every(({ allergenMetadata }) =>
        allergenMetadata.status === 'KNOWN'
          ? true
          : !('allergens' in allergenMetadata),
      ),
    ).toBe(true)
  })
})

describe('the food record schema', () => {
  test.each<[string, Record<string, unknown>]>([
    ['a status other than DRAFT', { status: 'REVIEWED' }],
    ['a key with capitals', { key: 'food:Egg' }],
    ['an unknown form', { form: 'STEAMED' }],
    ['an extra key', { calories: 100 }],
    ['a missing food group', { foodGroup: '' }],
    ['a negative density', { densityGPerMl: -1 }],
    ['a zero density', { densityGPerMl: 0 }],
    [
      'a gluten status other than not assessed',
      { gluten: { status: 'KNOWN', sources: [] } },
    ],
    [
      'a listed gluten source',
      { gluten: { status: 'NOT_ASSESSED', sources: ['WHEAT'] } },
    ],
    [
      'a duplicated unit weight',
      {
        unitWeights: [
          { unit: 'cup', gramsPerUnit: 1, source: 'x' },
          { unit: 'cup', gramsPerUnit: 2, source: 'x' },
        ],
      },
    ],
    [
      'a unit weight of zero grams',
      { unitWeights: [{ unit: 'cup', gramsPerUnit: 0, source: 'x' }] },
    ],
    [
      'an estimate without a real reason',
      {
        estimate: {
          method: 'SIMILAR_PRODUCT',
          reason: 'close',
          basisFdcId: 1,
          basisDescription: 'x',
        },
      },
    ],
    [
      'an estimate with another method',
      {
        estimate: {
          method: 'GUESS',
          reason: 'a long enough reason text here',
          basisFdcId: 1,
          basisDescription: 'x',
        },
      },
    ],
  ])('rejects %s', (_name, changes) => {
    expect(foodRecordSchema.safeParse(recordWith(changes)).success).toBe(false)
  })

  test.each<[string, Record<string, unknown>]>([
    [
      'negative energy',
      { energyKcal: { amount: -1, derivation: null, samples: null } },
    ],
    [
      'energy above 900',
      { energyKcal: { amount: 901, derivation: null, samples: null } },
    ],
    [
      'protein above 100 g',
      { proteinG: { amount: 101, derivation: null, samples: null } },
    ],
    [
      'samples without an amount',
      { fatG: { amount: null, derivation: null, samples: 3 } },
    ],
    ['zero samples', { fatG: { amount: 1, derivation: null, samples: 0 } }],
    [
      'an empty derivation',
      { fatG: { amount: 1, derivation: ' ', samples: null } },
    ],
    [
      'macros above 101 g together',
      {
        proteinG: { amount: 50, derivation: null, samples: null },
        fatG: { amount: 40, derivation: null, samples: null },
        carbsG: { amount: 12, derivation: null, samples: null },
      },
    ],
  ])('rejects %s', (_name, changes) => {
    expect(
      foodRecordSchema.safeParse(
        recordWith({ nutrients: nutrientsWith(changes) }),
      ).success,
    ).toBe(false)
  })

  test('accepts a missing nutrient value', () => {
    const result = foodRecordSchema.safeParse(
      recordWith({
        nutrients: nutrientsWith({
          fatG: { amount: null, derivation: null, samples: null },
        }),
      }),
    )

    expect(result.success).toBe(true)
  })

  test('rejects an unknown composition that lists a code twice', () => {
    const result = foodRecordSchema.safeParse(
      recordWith({
        allergenMetadata: {
          status: 'UNKNOWN',
          reason: 'BRAND_DEPENDENT',
          possibleAllergens: [
            { code: 'SOY', basis: 'TYPICAL_FORMULATION' },
            { code: 'SOY', basis: 'INGREDIENT_NAME' },
          ],
        },
      }),
    )

    expect(result.success).toBe(false)
  })

  test('rejects a possible allergen with a basis that does not exist', () => {
    const result = foodRecordSchema.safeParse(
      recordWith({
        allergenMetadata: {
          status: 'UNKNOWN',
          reason: 'DATA_GAP',
          possibleAllergens: [{ code: 'SOY', basis: 'GUESS' }],
        },
      }),
    )

    expect(result.success).toBe(false)
  })

  test('the first committed record is a valid record', () => {
    const [first] = records satisfies FoodRecord[]

    expect(foodRecordSchema.safeParse(first).success).toBe(true)
  })
})
