import { createHash } from 'node:crypto'

import {
  calculateRecipeNutrition,
  checkIngredientsForPerson,
  NutritionInputError,
  type AllergenCode,
  type CheckedIngredient,
  type IngredientPortion,
} from '@kitchensaver/nutrition'

import { LEFTOVER_CATEGORIES, SAFETY_CLASSES } from './constants.js'
import type { FoodRecord } from './food-record.schema.js'
import type { RecipeRecord } from './recipe-record.schema.js'
import { scheduleSteps } from './recipe-schedule.js'

export const RECIPE_BLOCKER_CODES = [
  'STRUCTURE_INVALID',
  'FOOD_UNRESOLVED',
  'FORM_MISMATCH',
  'ALLERGEN_DATA_GAP',
  'NUTRITION_UNAVAILABLE',
  'SAFETY_TEMPERATURE_MISSING',
  'SAFETY_TEMPERATURE_TOO_LOW',
  'DIET_FLAG_CONTRADICTION',
  'RESOURCE_LIMIT_EXCEEDED',
] as const

export type RecipeBlockerCode = (typeof RECIPE_BLOCKER_CODES)[number]

export interface RecipeBlocker {
  code: RecipeBlockerCode
  details: Record<string, string | number | string[]>
}

export interface RecipeValidation {
  blockers: RecipeBlocker[]
  inputHash: string
  schedule: ReturnType<typeof scheduleSteps>
  allergens: {
    contains: AllergenCode[]
    mayContain: AllergenCode[]
    possible: AllergenCode[]
    unverifiedIngredients: string[]
  }
  nutrition: ReturnType<typeof calculateRecipeNutrition> | null
}

function duplicates(values: readonly string[]) {
  return values.filter((value, index) => values.indexOf(value) !== index)
}

function structureBlockers(record: RecipeRecord): RecipeBlocker[] {
  const blockers: RecipeBlocker[] = []
  const add = (problem: string, ...ids: string[]) =>
    blockers.push({ code: 'STRUCTURE_INVALID', details: { problem, ids } })

  const ingredientIds = record.ingredients.map(({ id }) => id)
  const stepIds = record.steps.map(({ id }) => id)
  const componentKeys = record.components.map(({ key }) => key)
  const numbers = record.steps.map(({ n }) => n).sort((a, b) => a - b)
  duplicates(ingredientIds).forEach((id) => add('duplicate ingredient id', id))
  duplicates(stepIds).forEach((id) => add('duplicate step id', id))
  if (numbers.some((number, index) => number !== index + 1)) {
    add('step numbers must run 1..n without gaps or repeats')
  }
  const numberOf = new Map(record.steps.map(({ id, n }) => [id, n]))
  const used = new Set(record.steps.flatMap(({ ingredients }) => ingredients))
  for (const { id, after, ingredients, n } of record.steps) {
    for (const other of after) {
      const otherNumber = numberOf.get(other)
      if (otherNumber === undefined)
        add('step depends on a missing step', id, other)
      else if (otherNumber >= n)
        add('step depends on a later or same step', id, other)
    }
    for (const ingredientId of ingredients) {
      if (!ingredientIds.includes(ingredientId))
        add('step uses a missing ingredient', id, ingredientId)
    }
  }
  for (const { id, role, component } of record.ingredients) {
    if (role !== 'GARNISH' && !used.has(id))
      add('ingredient is not used in any step', id)
    if (component !== undefined && !componentKeys.includes(component))
      add('ingredient names a missing component', id, component)
  }
  for (const { ingredientId } of record.swaps) {
    if (!ingredientIds.includes(ingredientId))
      add('swap names a missing ingredient', ingredientId)
  }
  for (const { ingredientId } of record.safety) {
    if (!ingredientIds.includes(ingredientId))
      add('safety rule names a missing ingredient', ingredientId)
  }
  const { leftovers, mealPrep } = record
  if (mealPrep && leftovers === null) add('meal prep needs leftovers')
  if (leftovers) {
    const limits = LEFTOVER_CATEGORIES[leftovers.category]
    const freezable = limits.freezerMonthsMax !== null
    const freezerValid = freezable
      ? leftovers.freezerMonths !== null &&
        leftovers.freezerMonths <= limits.freezerMonthsMax
      : leftovers.freezerMonths === null
    if (leftovers.fridgeDays > limits.fridgeDaysMax || !freezerValid) {
      add('leftovers exceed the source limits', leftovers.category)
    }
  }
  return blockers
}

function foodBlockers(
  record: RecipeRecord,
  foods: ReadonlyMap<string, FoodRecord>,
): RecipeBlocker[] {
  const blockers: RecipeBlocker[] = []
  const references = [
    ...record.ingredients.map(({ id, food }) => ({ id, food })),
    ...record.swaps.map(({ ingredientId, to }) => ({
      id: ingredientId,
      food: to,
    })),
  ]
  for (const { id, food } of references) {
    const found = foods.get(food.key)
    if (!found || found.revision !== food.revision) {
      blockers.push({
        code: 'FOOD_UNRESOLVED',
        details: { ingredient: id, food: food.key },
      })
    }
  }
  for (const { id, food, form } of record.ingredients) {
    const found = foods.get(food.key)
    if (found && found.revision === food.revision && found.form !== form) {
      blockers.push({
        code: 'FORM_MISMATCH',
        details: { ingredient: id, quantityForm: form, foodForm: found.form },
      })
    }
  }
  return blockers
}

function safetyBlockers(
  record: RecipeRecord,
  foods: ReadonlyMap<string, FoodRecord>,
): RecipeBlocker[] {
  const blockers: RecipeBlocker[] = []
  for (const { id, food, form } of record.ingredients) {
    const required = foods.get(food.key)?.safetyClass
    if (!required || form !== 'RAW') continue
    const rule = record.safety.find(({ ingredientId }) => ingredientId === id)
    if (!rule) {
      blockers.push({
        code: 'SAFETY_TEMPERATURE_MISSING',
        details: { ingredient: id, productClass: required },
      })
      continue
    }
    const limit = SAFETY_CLASSES[required]
    if (
      rule.productClass !== required ||
      rule.minInternalTempF < limit.minInternalTempF ||
      rule.restMinutes < limit.restMinutes
    ) {
      blockers.push({
        code: 'SAFETY_TEMPERATURE_TOO_LOW',
        details: {
          ingredient: id,
          productClass: required,
          minInternalTempF: limit.minInternalTempF,
        },
      })
    }
  }
  return blockers
}

function dietBlockers(
  record: RecipeRecord,
  foods: ReadonlyMap<string, FoodRecord>,
): RecipeBlocker[] {
  const used = [
    ...record.ingredients.map(({ food }) => food.key),
    ...record.swaps.map(({ to }) => to.key),
  ]
  const blockers: RecipeBlocker[] = []
  if (record.isVegan && !record.isVegetarian) {
    blockers.push({
      code: 'DIET_FLAG_CONTRADICTION',
      details: { problem: 'vegan but not vegetarian' },
    })
  }
  const flagged = (
    claimed: boolean,
    excludes: (food: FoodRecord) => boolean,
    diet: string,
  ) => {
    const offending = used.filter((key) => {
      const food = foods.get(key)
      return food !== undefined && excludes(food)
    })
    if (claimed && offending.length > 0) {
      blockers.push({
        code: 'DIET_FLAG_CONTRADICTION',
        details: { diet, foods: offending },
      })
    }
  }
  flagged(
    record.isVegetarian,
    ({ excludesVegetarian }) => excludesVegetarian,
    'vegetarian',
  )
  flagged(record.isVegan, ({ excludesVegan }) => excludesVegan, 'vegan')
  return blockers
}

function toCheckedIngredient(
  { id }: RecipeRecord['ingredients'][number],
  food: FoodRecord,
): CheckedIngredient {
  const { allergenMetadata } = food
  return {
    id,
    names: [food.name.en],
    allergenMetadata:
      allergenMetadata.status === 'KNOWN'
        ? allergenMetadata
        : {
            status: 'UNKNOWN',
            reason: allergenMetadata.reason,
            possibleAllergens: allergenMetadata.possibleAllergens,
          },
  }
}

function toPortion(
  { grams, form, yieldFactor }: RecipeRecord['ingredients'][number],
  food: FoodRecord,
): IngredientPortion {
  const { energyKcal, proteinG, fatG, carbsG } = food.nutrients
  return {
    food: {
      id: food.key,
      state: food.form,
      per100g: {
        kcal: energyKcal.amount,
        proteinG: proteinG.amount,
        fatG: fatG.amount,
        carbsG: carbsG.amount,
      },
      source: {
        name: 'USDA FoodData Central',
        version: String(food.source.fdcId),
      },
    },
    grams,
    gramsState: form,
    ...(yieldFactor === undefined ? {} : { yieldFactor }),
  }
}

export function inputHashOf(
  record: RecipeRecord,
  foods: ReadonlyMap<string, FoodRecord>,
) {
  const used = [
    ...record.ingredients.map(({ food }) => food.key),
    ...record.swaps.map(({ to }) => to.key),
  ].sort()
  const foodRevisions = Object.fromEntries(
    [...new Set(used)].map((key) => [key, foods.get(key)?.revision ?? null]),
  )
  return createHash('sha256')
    .update(
      JSON.stringify({ record, foodRevisions }, (_key, value: unknown) =>
        value !== null && typeof value === 'object' && !Array.isArray(value)
          ? Object.fromEntries(
              Object.entries(value).sort(([first], [second]) =>
                first.localeCompare(second),
              ),
            )
          : value,
      ),
    )
    .digest('hex')
    .slice(0, 16)
}

export function validateRecipe(
  record: RecipeRecord,
  foods: ReadonlyMap<string, FoodRecord>,
): RecipeValidation {
  const blockers = [
    ...structureBlockers(record),
    ...foodBlockers(record, foods),
    ...safetyBlockers(record, foods),
    ...dietBlockers(record, foods),
  ]
  const schedule = scheduleSteps(record.steps)
  if (schedule.maxBurnerConcurrency > record.resources.burner) {
    blockers.push({
      code: 'RESOURCE_LIMIT_EXCEEDED',
      details: {
        burners: schedule.maxBurnerConcurrency,
        limit: record.resources.burner,
      },
    })
  }

  const resolved = record.ingredients.flatMap((ingredient) => {
    const food = foods.get(ingredient.food.key)
    return food && food.revision === ingredient.food.revision
      ? [{ ingredient, food }]
      : []
  })
  const allResolved = resolved.length === record.ingredients.length

  const badge = checkIngredientsForPerson(
    resolved.map(({ ingredient, food }) =>
      toCheckedIngredient(ingredient, food),
    ),
    { allergyStatus: 'NONE', allergies: [], exclusions: [] },
  ).badge
  for (const { ingredient, food } of resolved) {
    const { allergenMetadata } = food
    if (
      ingredient.required &&
      allergenMetadata.status === 'UNKNOWN' &&
      allergenMetadata.reason === 'DATA_GAP'
    ) {
      blockers.push({
        code: 'ALLERGEN_DATA_GAP',
        details: { ingredient: ingredient.id },
      })
    }
  }

  let nutrition: RecipeValidation['nutrition'] = null
  if (allResolved && !blockers.some(({ code }) => code === 'FORM_MISMATCH')) {
    try {
      nutrition = calculateRecipeNutrition(
        resolved.map(({ ingredient, food }) => toPortion(ingredient, food)),
      )
      if (nutrition.missing.length > 0) {
        blockers.push({
          code: 'NUTRITION_UNAVAILABLE',
          details: { missing: nutrition.missing },
        })
      }
    } catch (error) {
      if (!(error instanceof NutritionInputError)) throw error
      blockers.push({
        code: 'NUTRITION_UNAVAILABLE',
        details: { engineError: error.code },
      })
    }
  }

  return {
    blockers,
    inputHash: inputHashOf(record, foods),
    schedule,
    allergens: {
      contains: badge.allergens,
      mayContain: badge.mayContainAllergens,
      possible: badge.possibleAllergens,
      unverifiedIngredients: badge.unverifiedIngredientIds,
    },
    nutrition,
  }
}
