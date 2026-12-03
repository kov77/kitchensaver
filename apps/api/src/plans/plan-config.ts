import { MEAL_TYPES } from '@kitchensaver/nutrition'
import * as zod from 'zod'

import {
  BUDGET_TIERS,
  MAX_TIMEZONE_LENGTH,
  PANTRY_MODES,
  PLAN_CONFIG_SCHEMA_VERSION,
  QUICK_MINUTES,
} from './constants.js'

const TIMEZONE_PATTERN = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/

function isIanaTimezone(value: string) {
  if (!TIMEZONE_PATTERN.test(value)) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const timezoneSchema = zod
  .string()
  .max(MAX_TIMEZONE_LENGTH)
  .refine(isIanaTimezone, { message: 'Must be an IANA time zone name' })

export const mealTypesSchema = zod
  .array(zod.enum(MEAL_TYPES))
  .min(1)
  .refine((mealTypes) => new Set(mealTypes).size === mealTypes.length, {
    message: 'Meal types must be unique',
  })

export const planModesSchema = zod.strictObject({
  maxCookingMinutes: zod.literal(QUICK_MINUTES).nullable().default(null),
  budgetTier: zod.enum(BUDGET_TIERS).nullable().default(null),
  pantryMode: zod.enum(PANTRY_MODES).nullable().default(null),
  macroFit: zod.boolean().default(false),
  variety: zod.boolean().default(false),
  prepAhead: zod.boolean().default(false),
})

export const storedPlanConfigSchema = zod.strictObject({
  schemaVersion: zod.literal(PLAN_CONFIG_SCHEMA_VERSION),
  mealTypes: mealTypesSchema,
  modes: planModesSchema,
})

export type PlanModes = zod.infer<typeof planModesSchema>

export type StoredPlanConfig = zod.infer<typeof storedPlanConfigSchema>

export function buildStoredConfig(
  mealTypes: StoredPlanConfig['mealTypes'],
  modes: PlanModes,
): StoredPlanConfig {
  return {
    schemaVersion: PLAN_CONFIG_SCHEMA_VERSION,
    mealTypes,
    modes,
  }
}
