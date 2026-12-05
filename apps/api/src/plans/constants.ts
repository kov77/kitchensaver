import type { Prisma, PlanStatus } from '../generated/prisma/client.js'

export const MAX_PLAN_PARTICIPANTS = 12

export const MAX_EXTRA_PORTIONS = 20

export const MAX_PLAN_DAYS = 7

export const MAX_TIMEZONE_LENGTH = 64

export const PLAN_CONFIG_SCHEMA_VERSION = 1

export const PLAN_SNAPSHOT_SCHEMA_VERSION = 1

export const DEFAULT_PLAN_PAGE_SIZE = 20

export const MAX_PLAN_PAGE_SIZE = 100

export const QUICK_MINUTES = [15, 30, 45] as const

export const BUDGET_TIERS = ['LOW', 'MEDIUM'] as const

export const PANTRY_MODES = ['STRICT', 'FLEXIBLE'] as const

export const PLAN_LIST_FILTERS = ['open', 'archived', 'all'] as const

export const ALLOWED_STATUS_MOVES: Record<PlanStatus, readonly PlanStatus[]> = {
  DRAFT: ['SAVED', 'ARCHIVED'],
  SAVED: ['ACTIVE', 'ARCHIVED'],
  ACTIVE: ['ARCHIVED'],
  ARCHIVED: [],
}

export const PARTICIPANT_ORDER = [
  { selectedAt: 'asc' },
  { personId: 'asc' },
] satisfies Prisma.PlanParticipantOrderByWithRelationInput[]

export const PLAN_DETAIL_INCLUDE = {
  participants: {
    include: { person: { select: { name: true } } },
    orderBy: PARTICIPANT_ORDER,
  },
  meals: {
    include: { portions: { orderBy: { personId: 'asc' } } },
    orderBy: [{ mealDate: 'asc' }, { mealType: 'asc' }],
  },
} satisfies Prisma.MealPlanInclude

export const PLAN_SUMMARY_SELECT = {
  id: true,
  label: true,
  status: true,
  periodStartDate: true,
  periodDays: true,
  timezone: true,
  extraPortions: true,
  currentRevision: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { participants: true } },
} satisfies Prisma.MealPlanSelect
