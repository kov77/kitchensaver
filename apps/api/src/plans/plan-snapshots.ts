import * as zod from 'zod'

import {
  AllergenCode,
  AllergyStatus,
  GoalMode,
  GoalType,
} from '../generated/prisma/client.js'
import type { PersonForPlanning } from '../people/types.js'
import { personNotReady } from './plan-participant-errors.js'

export const goalSnapshotSchema = zod.strictObject({
  mode: zod.enum(GoalMode),
  goalType: zod.enum(GoalType),
  dailyKcal: zod.number().int().positive(),
  proteinG: zod.number().int().nullable(),
  fatG: zod.number().int().nullable(),
  carbsG: zod.number().int().nullable(),
  maintenanceKcal: zod.number().int().nullable(),
  goalRevision: zod.number().int(),
})

export const restrictionsSnapshotSchema = zod.strictObject({
  allergyStatus: zod.enum(AllergyStatus),
  allergies: zod.array(
    zod.strictObject({
      allergenCode: zod.enum(AllergenCode),
      customLabel: zod.string().nullable(),
      normalizedLabel: zod.string(),
    }),
  ),
  exclusions: zod.array(
    zod.strictObject({
      ingredientName: zod.string(),
      normalizedName: zod.string(),
    }),
  ),
})

export const preferencesSnapshotSchema = zod.strictObject({
  preferences: zod.array(
    zod.strictObject({
      ingredientName: zod.string(),
      normalizedName: zod.string(),
      rating: zod.number().int(),
    }),
  ),
})

export type GoalSnapshot = zod.infer<typeof goalSnapshotSchema>

export function buildSnapshots(
  person: PersonForPlanning,
  maintenanceKcal: number | null,
) {
  const { goal, allergyStatus, allergies, exclusions, preferences } = person
  if (!goal || allergyStatus === null) throw personNotReady(person)
  return {
    goalSnapshot: goalSnapshotSchema.parse({
      mode: goal.mode,
      goalType: goal.goalType,
      dailyKcal: goal.dailyKcal,
      proteinG: goal.proteinG,
      fatG: goal.fatG,
      carbsG: goal.carbsG,
      maintenanceKcal,
      goalRevision: goal.revision,
    }),
    restrictionsSnapshot: restrictionsSnapshotSchema.parse({
      allergyStatus,
      allergies: allergies.map(
        ({ allergenCode, customLabel, normalizedLabel }) => ({
          allergenCode,
          customLabel,
          normalizedLabel,
        }),
      ),
      exclusions: exclusions.map(({ ingredientName, normalizedName }) => ({
        ingredientName,
        normalizedName,
      })),
    }),
    preferencesSnapshot: preferencesSnapshotSchema.parse({
      preferences: preferences.map(
        ({ ingredientName, normalizedName, rating }) => ({
          ingredientName,
          normalizedName,
          rating,
        }),
      ),
    }),
  }
}
