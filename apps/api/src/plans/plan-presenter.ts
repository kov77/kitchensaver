import type { Prisma } from '../generated/prisma/client.js'
import type { PLAN_DETAIL_INCLUDE, PLAN_SUMMARY_SELECT } from './constants.js'
import { storedPlanConfigSchema } from './plan-config.js'
import { effectiveTargets } from './plan-kcal.js'
import {
  goalSnapshotSchema,
  preferencesSnapshotSchema,
  restrictionsSnapshotSchema,
} from './plan-snapshots.js'
import type {
  PlanDetailDto,
  PlanParticipantDto,
  PlanSummaryDto,
} from './plans.dto.js'
import { toIsoDate } from './utils.js'

type PlanSummaryRow = Prisma.MealPlanGetPayload<{
  select: typeof PLAN_SUMMARY_SELECT
}>

type PlanDetailRow = Prisma.MealPlanGetPayload<{
  include: typeof PLAN_DETAIL_INCLUDE
}>

type ParticipantRow = PlanDetailRow['participants'][number]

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
  participantCount: number,
): PlanSummaryDto {
  return {
    id,
    label,
    status,
    periodStart: toIsoDate(periodStartDate),
    days: periodDays,
    timezone,
    participantCount,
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
  return summaryFields(plan, _count.participants)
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

export function toPlanDetail({
  participants,
  config,
  ...plan
}: PlanDetailRow): PlanDetailDto {
  const { mealTypes, modes } = storedPlanConfigSchema.parse(config)
  return {
    ...summaryFields(plan, participants.length),
    mealTypes,
    modes,
    participants: participants.map(toParticipant),
  }
}
