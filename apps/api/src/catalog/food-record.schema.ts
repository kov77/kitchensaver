import {
  ALLERGEN_CODES,
  ALLERGEN_EVIDENCES,
  FOOD_STATES,
  POSSIBLE_ALLERGEN_BASES,
} from '@kitchensaver/nutrition'
import * as zod from 'zod'

import { FOOD_KEY_PATTERN, SAFETY_CLASS_NAMES } from './constants.js'

const nutrientSchema = zod
  .object({
    amount: zod.number().min(0).nullable(),
    derivation: zod.string().trim().min(1).nullable(),
    samples: zod.number().int().positive().nullable(),
  })
  .strict()
  .refine(({ amount, samples }) => amount !== null || samples === null, {
    message: 'samples need an amount',
  })

const allergenCodeSchema = zod.enum(ALLERGEN_CODES)

const knownAllergensSchema = zod
  .object({
    status: zod.literal('KNOWN'),
    evidence: zod.enum(ALLERGEN_EVIDENCES),
    allergens: zod.array(allergenCodeSchema),
    mayContain: zod.array(allergenCodeSchema),
    otherAllergenLabels: zod.array(zod.string().trim().min(1)),
  })
  .strict()

const unknownAllergensSchema = zod
  .object({
    status: zod.literal('UNKNOWN'),
    reason: zod.enum(['BRAND_DEPENDENT', 'DATA_GAP']),
    possibleAllergens: zod.array(
      zod
        .object({
          code: allergenCodeSchema,
          basis: zod.enum(POSSIBLE_ALLERGEN_BASES),
        })
        .strict(),
    ),
  })
  .strict()
  .refine(
    ({ possibleAllergens }) =>
      new Set(possibleAllergens.map(({ code }) => code)).size ===
      possibleAllergens.length,
    { message: 'a possible allergen code is listed twice' },
  )

const estimateSchema = zod
  .object({
    method: zod.literal('SIMILAR_PRODUCT'),
    reason: zod.string().trim().min(20),
    basisFdcId: zod.number().int().positive(),
    basisDescription: zod.string().trim().min(1),
  })
  .strict()

const usdaSourceSchema = zod
  .object({
    kind: zod.literal('USDA_FDC'),
    fdcId: zod.number().int().positive(),
    dataType: zod.string().trim().min(1),
    release: zod.string().trim().min(1),
    description: zod.string().trim().min(1),
    retrievedAt: zod.iso.date(),
    retrievedFrom: zod.url(),
    dataset: zod.string().trim().min(1),
  })
  .strict()

const labelMedianSourceSchema = zod
  .object({
    kind: zod.literal('DERIVED'),
    method: zod.literal('LABEL_MEDIAN'),
    description: zod.string().trim().min(1),
    retrievedAt: zod.iso.date(),
    retrievedFrom: zod.url(),
    dataset: zod.string().trim().min(1),
    products: zod
      .array(
        zod
          .object({
            reference: zod.string().trim().min(1),
            brand: zod.string().trim().min(1).nullable(),
            countries: zod.array(zod.string().trim().min(1)).min(1),
          })
          .strict(),
      )
      .min(3),
  })
  .strict()

const foodTableSourceSchema = zod
  .object({
    kind: zod.literal('DERIVED'),
    method: zod.literal('FOOD_TABLE'),
    description: zod.string().trim().min(1),
    retrievedAt: zod.iso.date(),
    retrievedFrom: zod.url(),
    dataset: zod.string().trim().min(1),
    references: zod.array(zod.url()).min(1),
  })
  .strict()

export const foodRecordSchema = zod
  .object({
    key: zod.string().regex(FOOD_KEY_PATTERN),
    revision: zod.number().int().min(1),
    status: zod.literal('DRAFT'),
    c0Key: zod.string().min(1),
    composition: zod.enum(['W', 'T', 'U']),
    safetyClass: zod.enum(SAFETY_CLASS_NAMES).nullable(),
    excludesVegetarian: zod.boolean(),
    excludesVegan: zod.boolean(),
    name: zod.object({ en: zod.string().trim().min(1) }).strict(),
    form: zod.enum(FOOD_STATES),
    foodGroup: zod.string().trim().min(1),
    nutrients: zod
      .object({
        energyKcal: nutrientSchema,
        proteinG: nutrientSchema,
        fatG: nutrientSchema,
        carbsG: nutrientSchema,
      })
      .strict(),
    source: zod.union([
      usdaSourceSchema,
      labelMedianSourceSchema,
      foodTableSourceSchema,
    ]),
    selectionNote: zod.string().trim().min(1).nullable(),
    estimate: estimateSchema.nullable(),
    energyNote: zod.string().nullable(),
    allergenMetadata: zod.discriminatedUnion('status', [
      knownAllergensSchema,
      unknownAllergensSchema,
    ]),
    gluten: zod
      .object({
        status: zod.literal('NOT_ASSESSED'),
        sources: zod.array(zod.never()),
      })
      .strict(),
    densityGPerMl: zod.number().positive().nullable(),
    unitWeights: zod.array(
      zod
        .object({
          unit: zod.string().trim().min(1).max(80),
          gramsPerUnit: zod.number().positive(),
          source: zod.string().trim().min(1),
        })
        .strict(),
    ),
  })
  .strict()
  .superRefine(
    (
      {
        nutrients,
        unitWeights,
        excludesVegetarian,
        excludesVegan,
        form,
        safetyClass,
        source,
        estimate,
      },
      context,
    ) => {
      if (estimate !== null && source.kind !== 'USDA_FDC') {
        context.addIssue({
          code: 'custom',
          message: 'an estimate needs a USDA basis record',
        })
      }
      if (form === 'RAW' && excludesVegetarian && safetyClass === null) {
        context.addIssue({
          code: 'custom',
          message: 'a raw animal food needs a safety class',
        })
      }
      if (excludesVegetarian && !excludesVegan) {
        context.addIssue({
          code: 'custom',
          message: 'a food that excludes vegetarians excludes vegans',
        })
      }
      const { energyKcal, proteinG, fatG, carbsG } = nutrients
      if (energyKcal.amount !== null && energyKcal.amount > 900) {
        context.addIssue({ code: 'custom', message: 'energy above 900 kcal' })
      }
      const macros = [proteinG, fatG, carbsG].map(({ amount }) => amount ?? 0)
      if (
        macros.some((grams) => grams > 100) ||
        macros.reduce((a, b) => a + b, 0) > 101
      ) {
        context.addIssue({ code: 'custom', message: 'macros above the limit' })
      }
      const units = unitWeights.map(({ unit }) => unit)
      if (new Set(units).size !== units.length) {
        context.addIssue({ code: 'custom', message: 'a unit is listed twice' })
      }
    },
  )

export const foodRecordsSchema = zod
  .array(foodRecordSchema)
  .refine(
    (records) =>
      new Set(records.map(({ key, revision }) => `${key}#${revision}`)).size ===
      records.length,
    { message: 'a food key and revision is listed twice' },
  )

export type FoodRecord = zod.infer<typeof foodRecordSchema>
