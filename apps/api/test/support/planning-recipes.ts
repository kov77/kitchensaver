import { randomUUID } from 'node:crypto'

import { normalizeName } from '@kitchensaver/nutrition'
import { onTestFinished } from 'vitest'

import type {
  AllergenCode,
  MealType,
  PrismaClient,
} from '../../src/generated/prisma/client.js'
import {
  CLASSIFICATION_SCHEMA_VERSION,
  RECIPE_STRUCTURES,
} from '../../src/catalog/constants.js'
import { createFoodItem, createRecipeVersion, reviewFood } from './catalog.js'

export interface IngredientSpec {
  name: string
  food?: { foodKey: string; revision: number }
  allergens?: AllergenCode[]
  mayContain?: AllergenCode[]
  possibleAllergens?: AllergenCode[]
  grams?: number
  required?: boolean
  displayAmount?: number
  displayUnit?: string
  safeTemperatureF?: number
}

export interface StepSpec {
  localId: string
  text: string
}

export interface PlanningRecipeSpec {
  slug?: string
  version?: number
  title?: string
  mealType?: MealType
  kcalPerServing?: number | null
  totalMinutes?: number
  servings?: { base: number; min: number; max: number }
  technique?: string
  structure?: string
  steps?: (string | StepSpec)[]
  ingredients: IngredientSpec[]
}

let recipeCounter = 0

function nextStructure() {
  const structure = RECIPE_STRUCTURES[recipeCounter % RECIPE_STRUCTURES.length]
  recipeCounter += 1
  return structure ?? 'PLATE'
}

function computedFor(kcalPerServing: number | null) {
  return {
    nutrition:
      kcalPerServing === null
        ? null
        : {
            perServing: {
              kcal: kcalPerServing,
              proteinG: 30,
              fatG: 15,
              carbsG: 50,
            },
            missing: [],
            energyCheck: null,
          },
  }
}

async function createIngredientFood(
  prisma: PrismaClient,
  {
    name,
    food: existing,
    allergens = [],
    mayContain = [],
    possibleAllergens,
  }: IngredientSpec,
) {
  if (existing) return existing
  const food = await createFoodItem(
    prisma,
    possibleAllergens
      ? {
          allergenKnowledge: 'UNKNOWN',
          allergenEvidence: null,
          unknownReason: 'BRAND_DEPENDENT',
          possibleAllergens: possibleAllergens.map((code) => ({
            code,
            basis: 'TYPICAL_FORMULATION',
          })),
        }
      : { allergens, mayContain },
  )
  await prisma.foodAlias.create({
    data: {
      foodKey: food.foodKey,
      language: 'en',
      term: name,
      normalizedKey: normalizeName(name),
    },
  })
  await reviewFood(prisma, food)
  return food
}

export async function publishPlanningRecipe(
  prisma: PrismaClient,
  {
    slug = `test-${randomUUID()}`,
    version: versionNumber = 1,
    title = `Dish ${randomUUID()}`,
    mealType = 'DINNER',
    kcalPerServing = 500,
    totalMinutes = 30,
    servings = { base: 2, min: 1, max: 6 },
    technique = 'SIMMER',
    structure = nextStructure(),
    steps = [],
    ingredients,
  }: PlanningRecipeSpec,
) {
  const { id: recipeId } = await prisma.recipe.create({
    data: { slug, kind: 'DISH' },
  })
  const version = await createRecipeVersion(
    prisma,
    {
      version: versionNumber,
      mealType,
      totalMinutes,
      activeMinutes: totalMinutes,
      unattendedMinutes: 0,
      servings: servings.base,
      servingsMin: servings.min,
      servingsMax: servings.max,
    },
    { recipeId },
  )
  const component = await prisma.recipeComponent.create({
    data: { recipeVersionId: version.id, key: 'main', position: 0 },
  })
  for (const [position, spec] of ingredients.entries()) {
    const food = await createIngredientFood(prisma, spec)
    const ingredient = await prisma.recipeIngredient.create({
      data: {
        recipeVersionId: version.id,
        localId: `ingredient-${position}`,
        position,
        foodKey: food.foodKey,
        foodRevision: food.revision,
        grams: spec.grams ?? 100,
        required: spec.required,
        form: 'RAW',
        role: position === 0 ? 'MAIN' : 'SIDE',
        componentId: component.id,
        displayAmount: spec.displayAmount,
        displayUnit: spec.displayUnit,
      },
    })
    if (spec.safeTemperatureF !== undefined) {
      await prisma.recipeSafety.create({
        data: {
          recipeVersionId: version.id,
          ingredientId: ingredient.id,
          productClass: 'poultry',
          minInternalTempF: spec.safeTemperatureF,
          restMinutes: 0,
          sourceName: 'Test source',
          sourceRetrievedAt: new Date('2026-11-28'),
        },
      })
    }
  }
  for (const [index, spec] of steps.entries()) {
    const { localId, text } =
      typeof spec === 'string' ? { localId: `step-${index}`, text: spec } : spec
    const step = await prisma.recipeStep.create({
      data: {
        recipeVersionId: version.id,
        localId,
        n: index + 1,
        phase: 'COOK',
        attended: true,
        durationMinutes: 5,
        ingredientIds: ['ingredient-0'],
      },
    })
    await prisma.recipeStepTranslation.create({
      data: { recipeStepId: step.id, language: 'en', text },
    })
  }
  await prisma.recipeTranslation.create({
    data: {
      recipeVersionId: version.id,
      language: 'en',
      title,
      summary: 'A test dish',
    },
  })
  await prisma.recipeVersion.update({
    where: { id: version.id },
    data: {
      status: 'REVIEWED',
      reviewedBy: 'tester',
      reviewedAt: new Date(),
      computed: computedFor(kcalPerServing),
      inputHash: 'hash',
      classification: {
        schemaVersion: CLASSIFICATION_SCHEMA_VERSION,
        technique,
        structure,
        flavorBase: 'test',
        culinaryFamily: `family-${recipeCounter}`,
      },
    },
  })
  const published = await prisma.recipeVersion.update({
    where: { id: version.id },
    data: { status: 'PUBLISHED' },
  })
  onTestFinished(async () => {
    await prisma.recipeVersion.update({
      where: { id: published.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SUPERSEDED',
      },
    })
  })
  return { id: published.id, title }
}
