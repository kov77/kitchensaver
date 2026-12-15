import { FOOD_STATES } from '@kitchensaver/nutrition'
import * as zod from 'zod'

import {
  CLASSIFICATION_SCHEMA_VERSION,
  FOOD_KEY_PATTERN,
  LEFTOVER_CATEGORIES,
  LEFTOVERS_SCHEMA_VERSION,
  RECIPE_STRUCTURES,
  RECIPE_TECHNIQUES,
  SAFETY_CLASS_NAMES,
  type LeftoverCategory,
} from './constants.js'

function hasAtMostDecimals(value: number, places: number) {
  const factor = 10 ** places
  return Math.abs(value * factor - Math.round(value * factor)) < 1e-6
}

const localId = zod.string().regex(/^[a-z0-9][a-z0-9_-]*$/)

const foodReference = zod
  .object({
    key: zod.string().regex(FOOD_KEY_PATTERN),
    revision: zod.number().int().min(1),
  })
  .strict()

const sourceSchema = zod
  .object({
    name: zod.string().trim().min(1),
    url: zod.string().regex(/^https:\/\/\S+$/),
    retrievedOn: zod.iso.date(),
  })
  .strict()

const slug = zod.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)

const kebab = zod
  .string()
  .max(40)
  .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)

const leftoverCategories = Object.keys(LEFTOVER_CATEGORIES) as [
  LeftoverCategory,
  ...LeftoverCategory[],
]

export const ingredientSchema = zod
  .object({
    id: localId,
    food: foodReference,
    grams: zod
      .number()
      .min(0)
      .max(5000)
      .refine((value) => hasAtMostDecimals(value, 2), {
        message: 'grams are stored with two decimals',
      }),
    form: zod.enum(FOOD_STATES),
    yieldFactor: zod
      .number()
      .min(0.05)
      .max(10)
      .refine((value) => hasAtMostDecimals(value, 3), {
        message: 'a yield factor is stored with three decimals',
      })
      .optional(),
    yieldBasis: zod.string().trim().min(1).optional(),
    role: zod.enum(['MAIN', 'SIDE', 'SAUCE', 'SEASONING', 'FAT', 'GARNISH']),
    required: zod.boolean(),
    component: localId.optional(),
    display: zod
      .object({
        amount: zod.number().positive(),
        unit: zod.string().trim().min(1),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    ({ yieldFactor, yieldBasis, form }) =>
      (yieldFactor === undefined) === (yieldBasis === undefined) &&
      (yieldFactor === undefined || form === 'RAW'),
    { message: 'a yield factor needs a basis and raw grams' },
  )

export const stepSchema = zod
  .object({
    id: localId,
    n: zod.number().int().min(1),
    phase: zod.enum(['PREP', 'COOK', 'REST', 'SERVE']),
    attended: zod.boolean(),
    durationMinutes: zod.number().int().min(0).max(1440),
    after: zod.array(localId),
    uses: zod.array(localId),
    ingredients: zod.array(localId),
    text: zod.object({ en: zod.string().trim().min(1) }).strict(),
  })
  .strict()

export const recipeRecordSchema = zod
  .object({
    slug,
    kind: zod.enum(['DISH', 'COMPONENT']),
    version: zod.number().int().min(1),
    status: zod.literal('DRAFT'),
    title: zod.object({ en: zod.string().trim().min(1) }).strict(),
    summary: zod.object({ en: zod.string().trim().min(1) }).strict(),
    mealType: zod.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']),
    cuisine: zod.string().trim().min(1),
    difficulty: zod.number().int().min(1).max(3),
    servings: zod
      .object({
        base: zod.number().int().min(1).max(24),
        min: zod.number().int().min(1).max(24),
        max: zod.number().int().min(1).max(24),
      })
      .strict()
      .refine(({ base, min, max }) => min <= base && base <= max, {
        message: 'servings must satisfy min <= base <= max',
      }),
    portioningMode: zod.enum(['COMPONENT_BASED', 'WHOLE_DISH']),
    mealPrep: zod.boolean(),
    familyFriendly: zod.boolean(),
    isVegetarian: zod.boolean(),
    isVegan: zod.boolean(),
    classification: zod
      .object({
        schemaVersion: zod.literal(CLASSIFICATION_SCHEMA_VERSION),
        technique: zod.enum(RECIPE_TECHNIQUES),
        structure: zod.enum(RECIPE_STRUCTURES),
        flavorBase: kebab,
        culinaryFamily: kebab,
      })
      .strict(),
    leftovers: zod
      .object({
        schemaVersion: zod.literal(LEFTOVERS_SCHEMA_VERSION),
        category: zod.enum(leftoverCategories),
        fridgeDays: zod.number().int().min(1),
        freezerMonths: zod.number().int().min(1).nullable(),
        reheatMinInternalTempF: zod.number().int().min(165).max(212),
        source: sourceSchema,
      })
      .strict()
      .nullable(),
    origin: zod.string().trim().min(1),
    resources: zod
      .object({ burner: zod.number().int().min(1).max(8) })
      .strict(),
    components: zod.array(zod.object({ key: localId }).strict()),
    ingredients: zod.array(ingredientSchema).min(1),
    swaps: zod.array(
      zod
        .object({
          ingredientId: localId,
          to: foodReference,
          ratio: zod
            .number()
            .positive()
            .max(10)
            .refine((value) => hasAtMostDecimals(value, 3), {
              message: 'a swap ratio is stored with three decimals',
            }),
        })
        .strict(),
    ),
    steps: zod.array(stepSchema).min(1),
    safety: zod.array(
      zod
        .object({
          ingredientId: localId,
          productClass: zod.enum(SAFETY_CLASS_NAMES),
          minInternalTempF: zod.number().int().min(100).max(212),
          restMinutes: zod.number().int().min(0).max(60),
          source: sourceSchema,
        })
        .strict(),
    ),
  })
  .strict()

export type RecipeRecord = zod.infer<typeof recipeRecordSchema>
