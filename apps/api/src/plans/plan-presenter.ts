import { sumServings } from '@kitchensaver/nutrition'

import type { Prisma } from '../generated/prisma/client.js'
import type { RecipeSummary } from '../catalog/planning-recipes.js'
import type { PLAN_DETAIL_INCLUDE, PLAN_SUMMARY_SELECT } from './constants.js'
import { roundPortionTotals } from './plan-meal-detail.js'
import { mealTotalsSchema } from './plan-meals.js'
import { storedPlanConfigSchema } from './plan-config.js'
import { effectiveTargets } from './plan-kcal.js'
import {
  goalSnapshotSchema,
  preferencesSnapshotSchema,
  restrictionsSnapshotSchema,
} from './plan-snapshots.js'
import type {
  PlanDetailDto,
  PlanMealDto,
  PlanParticipantDto,
  PlanSummaryDto,
} from './plans.dto.js'
import { toIsoDate } from '../common/dates.js'

type PlanSummaryRow = Prisma.MealPlanGetPayload<{
  select: typeof PLAN_SUMMARY_SELECT
}>

export type PlanDetailRow = Prisma.MealPlanGetPayload<{
  include: typeof PLAN_DETAIL_INCLUDE
}>

type ParticipantRow = PlanDetailRow['participants'][number]

type MealRow = PlanDetailRow['meals'][number]

interface PlanCounts {
  participantCount: number
  mealCount: number
}

function summaryFields(
  {
    id,
    label,
    status,
    periodStartDate,
    periodDays,
    timezone,
    extraPortions,
    currentRevision,
    archivedAt,
    createdAt,
    updatedAt,
  }: Omit<PlanSummaryRow, '_count'>,
  { participantCount, mealCount }: PlanCounts,
): PlanSummaryDto {
  return {
    id,
    label,
    status,
    periodStart: toIsoDate(periodStartDate),
    days: periodDays,
    timezone,
    participantCount,
    mealCount,
    extraPortions,
    revision: currentRevision,
    archivedAt: archivedAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  }
}

export function toPlanSummary({
  _count,
  ...plan
}: PlanSummaryRow): PlanSummaryDto {
  return summaryFields(plan, {
    participantCount: _count.participants,
    mealCount: _count.meals,
  })
}

function toParticipant({
  personId,
  person,
  selectedAt,
  goalSnapshot,
  restrictionsSnapshot,
  preferencesSnapshot,
  dailyKcalOverride,
  kcalWarningConfirmedFor,
}: ParticipantRow): PlanParticipantDto {
  const goal = goalSnapshotSchema.parse(goalSnapshot)
  return {
    personId,
    name: person.name,
    selectedAt: selectedAt.toISOString(),
    goal,
    restrictions: restrictionsSnapshotSchema.parse(restrictionsSnapshot),
    preferences:
      preferencesSnapshotSchema.parse(preferencesSnapshot).preferences,
    dailyKcalOverride,
    kcalWarningConfirmedFor,
    effectiveTargets: effectiveTargets(goal, dailyKcalOverride),
  }
}

function toMeal(
  { id, mealDate, mealType, status, recipeVersionId, portions }: MealRow,
  recipes: ReadonlyMap<string, RecipeSummary>,
  extraPortions: number,
): PlanMealDto {
  const recipe = recipes.get(recipeVersionId)
  if (!recipe)
    throw new Error('A plan meal points to an unknown recipe version')
  const rows = portions.map(({ personId, factor, nutritionTotals }) => {
    const { bound, ...totals } = mealTotalsSchema.parse(nutritionTotals)
    return {
      personId,
      factor: factor.toNumber(),
      ...roundPortionTotals(totals),
      bound,
    }
  })
  return {
    id,
    mealDate: toIsoDate(mealDate),
    mealType,
    status,
    recipe,
    servingsNeeded: sumServings(
      rows.map(({ factor }) => factor),
      extraPortions,
    ),
    portions: rows,
  }
}

export function toPlanDetail(
  { participants, meals, config, ...plan }: PlanDetailRow,
  recipes: ReadonlyMap<string, RecipeSummary>,
): PlanDetailDto {
  const { mealTypes, modes } = storedPlanConfigSchema.parse(config)
  return {
    ...summaryFields(plan, {
      participantCount: participants.length,
      mealCount: meals.length,
    }),
    mealTypes,
    modes,
    participants: participants.map(toParticipant),
    meals: meals.map((meal) => toMeal(meal, recipes, plan.extraPortions)),
  }
}
