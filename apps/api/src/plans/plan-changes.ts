import { ApiException } from '../common/api-exception.js'
import type {
  MealPlan,
  Prisma,
  PlanStatus,
} from '../generated/prisma/client.js'
import { ALLOWED_STATUS_MOVES, MAX_PLAN_PARTICIPANTS } from './constants.js'
import { buildStoredConfig, type StoredPlanConfig } from './plan-config.js'
import { participantNotInPlan } from './plans.errors.js'
import type { UpdatePlanRequest } from './plans.dto.js'
import { toDbDate } from '../common/dates.js'

export function assertStatusMove(from: PlanStatus, to: PlanStatus) {
  if (from === to || ALLOWED_STATUS_MOVES[from].includes(to)) return
  throw new ApiException(
    409,
    'PLAN_STATUS_TRANSITION_INVALID',
    'A plan can only move forward: draft, saved, active, archived',
    { from, to },
  )
}

export function assertPlanComposition(
  participantCount: number,
  extraPortions: number,
  macroFit: boolean,
) {
  if (participantCount + extraPortions < 1) {
    throw new ApiException(
      422,
      'PLAN_HAS_NO_PORTIONS',
      'A plan needs at least one participant or one extra portion',
    )
  }
  if (macroFit && participantCount === 0) {
    throw new ApiException(
      422,
      'PLAN_MODE_REQUIRES_PARTICIPANTS',
      'Macro fit needs at least one participant with a personal goal',
      { mode: 'macroFit' },
    )
  }
}

export function assertConsistentParticipantOperations(
  {
    addParticipantIds = [],
    removeParticipantIds = [],
    kcalOverrides = [],
  }: UpdatePlanRequest,
  existingIds: string[],
) {
  const existing = new Set(existingIds)
  const removed = new Set(removeParticipantIds)
  for (const personId of addParticipantIds) {
    if (removed.has(personId)) {
      throw new ApiException(
        422,
        'PLAN_PARTICIPANT_OPERATIONS_CONFLICT',
        'A person cannot be added and removed in one request',
        { personId },
      )
    }
    if (existing.has(personId)) {
      throw new ApiException(
        422,
        'PLAN_PARTICIPANT_ALREADY_IN_PLAN',
        'The person is already a participant; their snapshot is not renewed',
        { personId },
      )
    }
  }
  for (const personId of removeParticipantIds) {
    if (!existing.has(personId)) throw participantNotInPlan(personId)
  }
  const finalIds = new Set([
    ...existingIds.filter((personId) => !removed.has(personId)),
    ...addParticipantIds,
  ])
  for (const { personId } of kcalOverrides) {
    if (!finalIds.has(personId)) throw participantNotInPlan(personId)
  }
  if (finalIds.size > MAX_PLAN_PARTICIPANTS) {
    throw new ApiException(
      422,
      'PLAN_PARTICIPANT_LIMIT_REACHED',
      'The plan has too many participants',
      { limit: MAX_PLAN_PARTICIPANTS },
    )
  }
  return finalIds.size
}

export function nextConfig(
  current: StoredPlanConfig,
  { mealTypes, modes }: UpdatePlanRequest,
) {
  return buildStoredConfig(
    mealTypes ?? current.mealTypes,
    modes ?? current.modes,
  )
}

export function changedPlanFields(
  current: MealPlan,
  currentConfig: StoredPlanConfig,
  upcomingConfig: StoredPlanConfig,
  request: UpdatePlanRequest,
) {
  const { label, periodStart, days, timezone, extraPortions, status } = request
  const data: Prisma.MealPlanUpdateManyMutationInput = {}
  if (label !== undefined && label !== current.label) data.label = label
  if (periodStart !== undefined) {
    const periodStartDate = toDbDate(periodStart)
    if (periodStartDate.getTime() !== current.periodStartDate.getTime()) {
      data.periodStartDate = periodStartDate
    }
  }
  if (days !== undefined && days !== current.periodDays) {
    data.periodDays = days
  }
  if (timezone !== undefined && timezone !== current.timezone) {
    data.timezone = timezone
  }
  if (extraPortions !== undefined && extraPortions !== current.extraPortions) {
    data.extraPortions = extraPortions
  }
  if (JSON.stringify(upcomingConfig) !== JSON.stringify(currentConfig)) {
    data.config = upcomingConfig
  }
  if (status !== undefined) {
    assertStatusMove(current.status, status)
    if (status !== current.status) data.status = status
  }
  return data
}
