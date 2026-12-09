import {
  assessDailyKcal,
  OUTPUT_DECIMALS,
  roundTo,
} from '@kitchensaver/nutrition'
import * as zod from 'zod'

import { ApiException } from '../common/api-exception.js'
import { assertKcalAllowed } from '../nutrition-goals/goal-calculation.js'
import type { GoalSnapshot } from './plan-snapshots.js'

export interface KcalOverrideInput {
  dailyKcal: number
  warningConfirmedFor?: number | undefined
}

export interface KcalOverrideFields {
  dailyKcalOverride: number | null
  kcalWarningConfirmedFor: number | null
}

const detailsSchema = zod.record(zod.string(), zod.unknown())

function withPersonId(error: unknown, personId: string) {
  if (!(error instanceof ApiException)) return error
  const details = detailsSchema.safeParse(error.details)
  return new ApiException(error.getStatus(), error.code, error.message, {
    ...(details.success ? details.data : {}),
    personId,
  })
}

export function resolveKcalOverride(
  personId: string,
  { dailyKcal, warningConfirmedFor }: KcalOverrideInput,
  maintenanceKcal: number | null,
): KcalOverrideFields {
  try {
    assertKcalAllowed(
      dailyKcal,
      maintenanceKcal,
      warningConfirmedFor === dailyKcal,
    )
  } catch (error) {
    throw withPersonId(error, personId)
  }
  const { level } = assessDailyKcal(dailyKcal, maintenanceKcal)
  return {
    dailyKcalOverride: dailyKcal,
    kcalWarningConfirmedFor: level === 'WARNING' ? dailyKcal : null,
  }
}

function scaleGrams(grams: number | null, factor: number) {
  return grams === null
    ? null
    : roundTo(grams * factor, OUTPUT_DECIMALS.targetGrams)
}

export function effectiveTargets(
  { dailyKcal, proteinG, fatG, carbsG }: GoalSnapshot,
  dailyKcalOverride: number | null,
) {
  if (dailyKcalOverride === null) return { dailyKcal, proteinG, fatG, carbsG }
  const factor = dailyKcalOverride / dailyKcal
  return {
    dailyKcal: dailyKcalOverride,
    proteinG: scaleGrams(proteinG, factor),
    fatG: scaleGrams(fatG, factor),
    carbsG: scaleGrams(carbsG, factor),
  }
}
