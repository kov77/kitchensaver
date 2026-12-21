import { describe, expect, test } from 'vitest'

import { loadFoodRecords } from './food-dataset.js'
import type { FoodRecord } from './food-record.schema.js'
import { loadRecipeRecords } from './recipe-dataset.js'
import {
  recipeRecordSchema,
  type RecipeRecord,
} from './recipe-record.schema.js'
import { validateRecipe } from './recipe-validation.js'

const foods = new Map(
  loadFoodRecords(
    new URL('../../../../data/foods/foods.json', import.meta.url),
  ).map((food) => [food.key, food]),
)

const stirFry = loadRecipeRecords(
  new URL('../../test/fixtures/catalog-recipes/', import.meta.url).pathname,
).find(({ slug }) => slug === 'chicken-broccoli-stir-fry')

function baseRecipe(): RecipeRecord {
  if (!stirFry) throw new Error('The stir-fry recipe is missing')
  return structuredClone(stirFry)
}

function ingredientOf(record: RecipeRecord, id: string) {
  const found = record.ingredients.find((ingredient) => ingredient.id === id)
  if (!found) throw new Error(`Missing ingredient ${id}`)
  return found
}

function stepOf(record: RecipeRecord, id: string) {
  const found = record.steps.find((step) => step.id === id)
  if (!found) throw new Error(`Missing step ${id}`)
  return found
}

function firstOf<Item>(items: readonly Item[]) {
  const [first] = items
  if (first === undefined) throw new Error('The list is empty')
  return first
}

function codesOf(record: RecipeRecord, available = foods) {
  return validateRecipe(record, available).blockers.map(({ code }) => code)
}

function withFood(key: string, change: (food: FoodRecord) => FoodRecord) {
  const copy = new Map(foods)
  const food = copy.get(key)
  if (!food) throw new Error(`Missing food ${key}`)
  copy.set(key, change(food))
  return copy
}

function expectedTotals(record: RecipeRecord) {
  const totals = { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 }
  for (const { food, grams } of record.ingredients) {
    const found = foods.get(food.key)
    if (!found) throw new Error(`Missing food ${food.key}`)
    const { nutrients } = found
    totals.kcal += ((nutrients.energyKcal.amount ?? 0) * grams) / 100
    totals.proteinG += ((nutrients.proteinG.amount ?? 0) * grams) / 100
    totals.fatG += ((nutrients.fatG.amount ?? 0) * grams) / 100
    totals.carbsG += ((nutrients.carbsG.amount ?? 0) * grams) / 100
  }
  return totals
}

describe('the committed stir-fry recipe', () => {
  test('has no blockers', () => {
    expect(validateRecipe(baseRecipe(), foods).blockers).toEqual([])
  })

  test('matches an independent calculation of the nutrition totals', () => {
    const record = baseRecipe()
    const { nutrition } = validateRecipe(record, foods)
    const expected = expectedTotals(record)

    expect(nutrition?.totals.kcal).toBeCloseTo(expected.kcal, 9)
    expect(nutrition?.totals.proteinG).toBeCloseTo(expected.proteinG, 9)
    expect(nutrition?.totals.fatG).toBeCloseTo(expected.fatG, 9)
    expect(nutrition?.totals.carbsG).toBeCloseTo(expected.carbsG, 9)
  })

  test('adds the water the rice takes up to the finished mass but not to the energy', () => {
    const record = baseRecipe()
    const { nutrition } = validateRecipe(record, foods)
    const rice = record.ingredients.find(({ id }) => id === 'rice')
    const others = record.ingredients
      .filter(({ id }) => id !== 'rice')
      .reduce((sum, { grams }) => sum + grams, 0)

    expect(nutrition?.finishedMassG).toBeCloseTo(
      others + (rice?.grams ?? 0) * (rice?.yieldFactor ?? 1),
      9,
    )
  })

  test('schedules the rice in parallel with the preparation', () => {
    const { schedule } = validateRecipe(baseRecipe(), foods)

    expect(schedule.activeMinutes).toBe(33)
    expect(schedule.unattendedMinutes).toBe(20)
    expect(schedule.totalMinutes).toBe(33)
    expect(schedule.maxBurnerConcurrency).toBe(1)
  })

  test('summarises the allergens of the recipe as written', () => {
    const { allergens } = validateRecipe(baseRecipe(), foods)

    expect(allergens.contains).toEqual(['SESAME'])
    expect(allergens.mayContain).toEqual([])
    expect(allergens.possible).toEqual(['SOY', 'WHEAT'])
    expect(allergens.unverifiedIngredients).toEqual(['soy'])
  })

  test('has a stable input hash that follows every input', () => {
    const record = baseRecipe()
    const hash = validateRecipe(record, foods).inputHash

    expect(hash).toMatch(/^[0-9a-f]{16}$/)
    expect(validateRecipe(baseRecipe(), foods).inputHash).toBe(hash)

    const heavier = baseRecipe()
    const first = firstOf(heavier.ingredients)
    first.grams += 1
    expect(validateRecipe(heavier, foods).inputHash).not.toBe(hash)

    const newRevision = withFood('food:chicken-breast', (food) => ({
      ...food,
      revision: 2,
    }))
    const pinned = baseRecipe()
    const chicken = ingredientOf(pinned, 'chicken')
    chicken.food.revision = 2
    expect(validateRecipe(pinned, newRevision).inputHash).not.toBe(hash)
  })
})

describe('the blockers of a recipe', () => {
  test('a raw poultry ingredient without a temperature blocks', () => {
    const record = baseRecipe()
    record.safety = []

    expect(codesOf(record)).toContain('SAFETY_TEMPERATURE_MISSING')
  })

  test.each([
    ['a temperature below the poultry limit', { minInternalTempF: 150 }],
    [
      'the ground meat class for chicken',
      { productClass: 'GROUND_MEAT' as const },
    ],
  ])('%s blocks', (_name, change) => {
    const record = baseRecipe()
    const rule = firstOf(record.safety)
    Object.assign(rule, change)

    expect(codesOf(record)).toContain('SAFETY_TEMPERATURE_TOO_LOW')
  })

  test('a quantity form that differs from the food form blocks', () => {
    const record = baseRecipe()
    const chicken = ingredientOf(record, 'chicken')
    chicken.form = 'COOKED'

    expect(codesOf(record)).toContain('FORM_MISMATCH')
  })

  test.each([
    [
      'an unknown food',
      (record: RecipeRecord) => {
        const first = firstOf(record.ingredients)
        first.food.key = 'food:does-not-exist'
      },
    ],
    [
      'a revision that does not exist',
      (record: RecipeRecord) => {
        const first = firstOf(record.ingredients)
        first.food.revision = 9
      },
    ],
  ])('%s blocks', (_name, change) => {
    const record = baseRecipe()
    change(record)

    expect(codesOf(record)).toContain('FOOD_UNRESOLVED')
  })

  test.each([
    ['a vegetarian claim with chicken', { isVegetarian: true }],
    ['a vegan claim with chicken', { isVegan: true, isVegetarian: true }],
    [
      'a vegan claim without a vegetarian one',
      { isVegan: true, isVegetarian: false },
    ],
  ])('%s blocks', (_name, change) => {
    const record = { ...baseRecipe(), ...change }

    expect(codesOf(record)).toContain('DIET_FLAG_CONTRADICTION')
  })

  test('overlapping burner use above the limit blocks', () => {
    const record = baseRecipe()
    const rice = stepOf(record, 's2')
    rice.durationMinutes = 40

    expect(codesOf(record)).toContain('RESOURCE_LIMIT_EXCEEDED')
  })

  test.each([
    [
      'an ingredient that no step uses',
      (record: RecipeRecord) => {
        const first = firstOf(record.ingredients)
        record.ingredients.push({ ...first, id: 'extra' })
      },
    ],
    [
      'a step that depends on a later step',
      (record: RecipeRecord) => {
        const second = stepOf(record, 's2')
        second.after = ['s5']
      },
    ],
    [
      'a step that depends on a missing step',
      (record: RecipeRecord) => {
        const second = stepOf(record, 's2')
        second.after = ['s99']
      },
    ],
    [
      'a repeated step number',
      (record: RecipeRecord) => {
        const second = stepOf(record, 's2')
        second.n = 1
      },
    ],
    [
      'a repeated ingredient id',
      (record: RecipeRecord) => {
        const first = firstOf(record.ingredients)
        record.ingredients.push({ ...first })
      },
    ],
    [
      'an ingredient in a component that does not exist',
      (record: RecipeRecord) => {
        const first = firstOf(record.ingredients)
        first.component = 'missing'
      },
    ],
    [
      'meal prep without leftovers',
      (record: RecipeRecord) => {
        record.mealPrep = true
      },
    ],
    [
      'leftovers beyond the source limit',
      (record: RecipeRecord) => {
        record.leftovers = {
          schemaVersion: 1,
          category: 'PIZZA',
          fridgeDays: 5,
          freezerMonths: 1,
          reheatMinInternalTempF: 165,
          source: {
            name: 'x',
            url: 'https://example.com',
            retrievedOn: '2026-11-29',
          },
        }
      },
    ],
  ])('%s blocks', (_name, change) => {
    const record = baseRecipe()
    change(record)

    expect(codesOf(record)).toContain('STRUCTURE_INVALID')
  })

  test('a missing nutrient value blocks and leaves the total missing', () => {
    const without = withFood('food:chicken-breast', (food) => ({
      ...food,
      nutrients: {
        ...food.nutrients,
        fatG: { amount: null, derivation: null, samples: null },
      },
    }))

    const result = validateRecipe(baseRecipe(), without)

    expect(result.blockers.map(({ code }) => code)).toContain(
      'NUTRITION_UNAVAILABLE',
    )
    expect(result.nutrition?.totals.fatG).toBeNull()
    expect(result.nutrition?.missing).toEqual(['fatG'])
  })

  test('an ingredient with a data gap in its allergen data blocks', () => {
    const gap = withFood('food:soy-sauce', (food) => ({
      ...food,
      allergenMetadata: {
        status: 'UNKNOWN',
        reason: 'DATA_GAP',
        possibleAllergens: [],
      },
    }))

    expect(codesOf(baseRecipe(), gap)).toContain('ALLERGEN_DATA_GAP')
  })

  test('an unknown brand composition does not block', () => {
    expect(codesOf(baseRecipe())).not.toContain('ALLERGEN_DATA_GAP')
  })
})

describe('swaps, optional raw foods and duplicates', () => {
  test('a swap to raw poultry without a covering temperature blocks', () => {
    const record = baseRecipe()
    record.swaps = [
      {
        ingredientId: 'broccoli',
        to: { key: 'food:chicken-breast', revision: 1 },
        ratio: 1,
      },
    ]

    expect(codesOf(record)).toContain('SAFETY_TEMPERATURE_MISSING')
  })

  test('a swap to raw poultry for a poultry ingredient is covered by its rule', () => {
    const record = baseRecipe()
    record.swaps = [
      {
        ingredientId: 'chicken',
        to: { key: 'food:turkey-ground', revision: 1 },
        ratio: 1,
      },
    ]

    expect(codesOf(record)).toEqual([])
  })

  test('a swap to a stricter class than the rule covers blocks', () => {
    const record = baseRecipe()
    record.swaps = [
      {
        ingredientId: 'chicken',
        to: { key: 'food:beef-sirloin', revision: 1 },
        ratio: 1,
      },
    ]

    expect(codesOf(record)).toContain('SAFETY_TEMPERATURE_MISSING')
  })

  test('a swap to a plant food needs no temperature', () => {
    const record = baseRecipe()
    record.swaps = [
      {
        ingredientId: 'broccoli',
        to: { key: 'food:cauliflower', revision: 1 },
        ratio: 1,
      },
    ]

    expect(codesOf(record)).toEqual([])
  })

  test('an optional raw egg still needs its temperature', () => {
    const record = baseRecipe()
    record.ingredients.push({
      id: 'egg',
      food: { key: 'food:egg', revision: 1 },
      grams: 50,
      form: 'RAW',
      role: 'GARNISH',
      required: false,
    })

    expect(codesOf(record)).toContain('SAFETY_TEMPERATURE_MISSING')
  })

  test('a rest time below the red meat requirement blocks', () => {
    const record = baseRecipe()
    const chicken = ingredientOf(record, 'chicken')
    chicken.food.key = 'food:beef-sirloin'
    firstOf(record.safety).productClass = 'WHOLE_CUT_RED_MEAT'
    firstOf(record.safety).minInternalTempF = 145
    firstOf(record.safety).restMinutes = 0

    const blockers = validateRecipe(record, foods).blockers

    expect(blockers.map(({ code }) => code)).toContain(
      'SAFETY_TEMPERATURE_TOO_LOW',
    )
  })

  test('a wrong product class is reported as such', () => {
    const record = baseRecipe()
    firstOf(record.safety).productClass = 'GROUND_MEAT'

    const blocker = validateRecipe(record, foods).blockers.find(
      ({ code }) => code === 'SAFETY_TEMPERATURE_TOO_LOW',
    )

    expect(blocker?.details['problem']).toBe('wrong product class')
  })

  test.each([
    [
      'a repeated component',
      (record: RecipeRecord) => {
        record.components.push({ key: firstOf(record.components).key })
      },
    ],
    [
      'a repeated safety rule',
      (record: RecipeRecord) => {
        record.safety.push({ ...firstOf(record.safety) })
      },
    ],
    [
      'a repeated swap',
      (record: RecipeRecord) => {
        const swap = {
          ingredientId: 'broccoli',
          to: { key: 'food:cauliflower', revision: 1 },
          ratio: 1,
        }
        record.swaps = [swap, { ...swap }]
      },
    ],
  ])('%s blocks', (_name, change) => {
    const record = baseRecipe()
    change(record)

    expect(codesOf(record)).toContain('STRUCTURE_INVALID')
  })

  test('an unresolved food is listed as unverified in the allergen summary', () => {
    const record = baseRecipe()
    ingredientOf(record, 'chicken').food.key = 'food:does-not-exist'

    const { allergens } = validateRecipe(record, foods)

    expect(allergens.unverifiedIngredients).toContain('chicken')
  })

  test('a corrected food in the same revision changes the input hash', () => {
    const record = baseRecipe()
    const before = validateRecipe(record, foods).inputHash
    const corrected = withFood('food:soy-sauce', (food) => ({
      ...food,
      allergenMetadata: {
        status: 'UNKNOWN',
        reason: 'BRAND_DEPENDENT',
        possibleAllergens: [{ code: 'SOY', basis: 'INGREDIENT_NAME' }],
      },
    }))

    expect(validateRecipe(record, corrected).inputHash).not.toBe(before)
  })
})

describe('the recipe record schema', () => {
  test('refuses a yield factor without its basis', () => {
    const record = baseRecipe()
    const rice = ingredientOf(record, 'rice')
    delete rice.yieldBasis

    expect(recipeRecordSchema.safeParse(record).success).toBe(false)
  })

  test('refuses a yield factor on cooked grams', () => {
    const record = baseRecipe()
    const rice = ingredientOf(record, 'rice')
    rice.form = 'COOKED'

    expect(recipeRecordSchema.safeParse(record).success).toBe(false)
  })

  test.each([
    [
      'grams with three decimals',
      (record: RecipeRecord) => {
        ingredientOf(record, 'chicken').grams = 8.333
      },
    ],
    [
      'a yield factor with four decimals',
      (record: RecipeRecord) => {
        ingredientOf(record, 'rice').yieldFactor = 2.8085
      },
    ],
  ])('refuses %s that the database would round', (_name, change) => {
    const record = baseRecipe()
    change(record)

    expect(recipeRecordSchema.safeParse(record).success).toBe(false)
  })

  test.each([
    ['a status other than DRAFT', { status: 'PUBLISHED' }],
    ['servings below the minimum', { servings: { base: 2, min: 3, max: 6 } }],
    ['a difficulty of 4', { difficulty: 4 }],
    [
      'an unknown technique',
      {
        classification: {
          schemaVersion: 1,
          technique: 'GRILL',
          structure: 'BOWL',
          flavorBase: 'x',
          culinaryFamily: 'y',
        },
      },
    ],
    ['an extra key', { calories: 500 }],
  ])('refuses %s', (_name, change) => {
    expect(
      recipeRecordSchema.safeParse({ ...baseRecipe(), ...change }).success,
    ).toBe(false)
  })
})
