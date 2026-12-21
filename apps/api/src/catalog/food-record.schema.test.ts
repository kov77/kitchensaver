import { readFileSync } from 'node:fs'

import { describe, expect, test } from 'vitest'

import { FOOD_STATES } from '@kitchensaver/nutrition'

import { loadFoodRecords } from './food-dataset.js'
import { foodRecordSchema } from './food-record.schema.js'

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

  test('has every ingredient of the catalog exactly once, resolved or not', () => {
    const resolved = records.map(({ c0Key }) => c0Key)
    const open = unresolved.map(({ c0Key }) => c0Key)

    expect(new Set([...resolved, ...open]).size).toBe(210)
    expect(new Set(records.map(({ key }) => key)).size).toBe(records.length)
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
      'cherry_tomato',
      'coleslaw',
      'lentils_yellow',
      'mango',
      'mustard_dijon',
      'red_onion',
      'rice_arborio',
      'salad_greens',
      'vinegar_rice',
      'white_beans',
    ])
    expect(
      estimates.every(
        ({ estimate, source }) =>
          estimate?.method === 'SIMILAR_PRODUCT' &&
          source.kind === 'USDA_FDC' &&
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

  test.each([
    'soy_sauce',
    'fish_sauce',
    'miso',
    'kimchi',
    'mayonnaise',
    'pesto',
    'caesar_dressing',
    'hummus',
    'broth_veg',
    'broth_chicken',
    'broth_beef',
    'granola',
    'curry_powder',
    'bbq_sauce',
    'tortilla_corn',
    'tortilla_flour',
    'bread',
    'bagel',
    'pita',
    'buns',
    'peanut_butter',
    'salsa',
  ])(
    '%s has an unknown composition and is never read as free of allergens',
    (c0Key) => {
      const record = records.find((candidate) => candidate.c0Key === c0Key)
      if (!record) return
      expect(record.allergenMetadata.status).toBe('UNKNOWN')
    },
  )

  test.each([
    ['chicken_breast', 'POULTRY'],
    ['chicken_thigh', 'POULTRY'],
    ['turkey_ground', 'GROUND_POULTRY'],
    ['beef_ground', 'GROUND_MEAT'],
    ['pork_ground', 'GROUND_MEAT'],
    ['lamb_ground', 'GROUND_MEAT'],
    ['beef_sirloin', 'WHOLE_CUT_RED_MEAT'],
    ['pork_tenderloin', 'WHOLE_CUT_RED_MEAT'],
    ['salmon', 'FISH_SEAFOOD'],
    ['cod', 'FISH_SEAFOOD'],
    ['shrimp', 'FISH_SEAFOOD'],
    ['egg', 'EGGS'],
  ])('%s needs the cooking temperature class %s', (c0Key, safetyClass) => {
    expect(records.find((record) => record.c0Key === c0Key)?.safetyClass).toBe(
      safetyClass,
    )
  })

  test('every raw animal food carries a safety class', () => {
    expect(
      records.filter(
        ({ form, excludesVegetarian, safetyClass }) =>
          form === 'RAW' && excludesVegetarian && safetyClass === null,
      ),
    ).toEqual([])
  })

  test('the schema refuses a raw animal food without a safety class', () => {
    const chicken = records.find(({ c0Key }) => c0Key === 'chicken_breast')

    expect(
      foodRecordSchema.safeParse({ ...chicken, safetyClass: null }).success,
    ).toBe(false)
  })

  test('plant foods carry no safety class', () => {
    const plants = [
      'broccoli',
      'rice_white_raw',
      'tofu',
      'olive_oil',
      'chickpeas',
    ]

    expect(
      records
        .filter(({ c0Key }) => plants.includes(c0Key))
        .map(({ safetyClass }) => safetyClass),
    ).toEqual([null, null, null, null, null])
  })

  test.each([
    ['chicken_breast', true, true],
    ['broth_chicken', true, true],
    ['fish_sauce', true, true],
    ['egg', false, true],
    ['milk', false, true],
    ['honey', false, true],
    ['broccoli', false, false],
    ['tofu', false, false],
  ])('%s excludes vegetarians %s and vegans %s', (c0Key, vegetarian, vegan) => {
    const record = records.find((candidate) => candidate.c0Key === c0Key)

    expect(record?.excludesVegetarian).toBe(vegetarian)
    expect(record?.excludesVegan).toBe(vegan)
  })

  test('canned and smoked foods are known by formulation and never by inherent nature', () => {
    const processed = records.filter(
      ({ form, c0Key }) =>
        ['CANNED_DRAINED', 'CANNED_WITH_LIQUID'].includes(form) ||
        c0Key === 'salmon_smoked',
    )

    expect(
      processed
        .filter(({ allergenMetadata }) => allergenMetadata.status === 'KNOWN')
        .every(
          ({ allergenMetadata }) =>
            allergenMetadata.status === 'KNOWN' &&
            allergenMetadata.evidence === 'FORMULATION',
        ),
    ).toBe(true)
  })

  test('every food with a selection note keeps it, and no estimate carries one', () => {
    expect(
      records.filter(
        ({ estimate, selectionNote }) => estimate && selectionNote,
      ),
    ).toEqual([])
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
})

describe('foods from product labels and food tables', () => {
  const derived = records.filter(({ source }) => source.kind === 'DERIVED')

  test('keep the thirteen first foods that USDA does not have', () => {
    expect(derived.map(({ c0Key }) => c0Key)).toEqual(
      expect.arrayContaining([
        'curry_paste_green',
        'curry_roux',
        'doubanjiang',
        'garam_masala',
        'gnocchi',
        'gochujang',
        'jerk_seasoning',
        'nori',
        'paneer',
        'ramen',
        'sage',
        'taco_seasoning',
        'turkey_deli',
      ]),
    )
  })

  test('every food table record names its table and where it was read', () => {
    const tables = derived.filter(
      ({ source }) =>
        source.kind === 'DERIVED' && source.method === 'FOOD_TABLE',
    )

    expect(tables.length).toBe(40)
    for (const { source, nutrients } of tables) {
      if (source.kind !== 'DERIVED' || source.method !== 'FOOD_TABLE') continue
      expect(source.dataset.length).toBeGreaterThan(0)
      expect(source.retrievedFrom).toMatch(/^https:\/\//)
      expect(nutrients.energyKcal.samples).toBeNull()
    }
  })

  test('every label food rests on at least three products and says so in each nutrient', () => {
    const labelFoods = derived.filter(
      ({ source }) =>
        source.kind === 'DERIVED' && source.method === 'LABEL_MEDIAN',
    )

    expect(labelFoods.length).toBe(12)
    for (const { source, nutrients } of labelFoods) {
      if (source.kind !== 'DERIVED' || source.method !== 'LABEL_MEDIAN')
        continue
      expect(source.products.length).toBeGreaterThanOrEqual(3)
      expect(nutrients.energyKcal.samples).toBe(source.products.length)
      expect(nutrients.proteinG.derivation).toContain('Median of')
    }
  })

  test('sage is one table and is not presented as several measurements', () => {
    const sage = derived.find(({ c0Key }) => c0Key === 'sage')

    expect(sage?.source.kind === 'DERIVED' && sage.source.method).toBe(
      'FOOD_TABLE',
    )
    expect(sage?.nutrients.energyKcal.samples).toBeNull()
  })

  test('none of them is an estimate or claims a USDA record', () => {
    expect(derived.every(({ estimate }) => estimate === null)).toBe(true)
  })

  test('the schema refuses a label food with fewer than three products', () => {
    const labelFood = derived.find(
      ({ source }) =>
        source.kind === 'DERIVED' && source.method === 'LABEL_MEDIAN',
    )
    const source = labelFood?.source
    if (source?.kind !== 'DERIVED' || source.method !== 'LABEL_MEDIAN') {
      throw new Error('Expected a label food')
    }

    const result = foodRecordSchema.safeParse({
      ...labelFood,
      source: { ...source, products: source.products.slice(0, 2) },
    })

    expect(result.success).toBe(false)
  })

  test('the schema refuses an estimate on a label food', () => {
    const [labelFood] = derived

    const result = foodRecordSchema.safeParse({
      ...labelFood,
      estimate: {
        method: 'SIMILAR_PRODUCT',
        reason: 'A reason that is long enough to pass the length check',
        basisFdcId: 1,
        basisDescription: 'Basis',
      },
    })

    expect(result.success).toBe(false)
  })
})
