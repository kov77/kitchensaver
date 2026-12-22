import type {
  Prisma,
  PlanStatus,
  ShoppingMarkState,
} from '../generated/prisma/client.js'
import type { ShoppingDepartment } from './types.js'

export const MAX_PLAN_PARTICIPANTS = 12

export const MAX_EXTRA_PORTIONS = 20

export const MAX_PLAN_DAYS = 7

export const MAX_REMOVAL_PLANS = 500

export const REMOVAL_OUTCOMES = ['KEEPS_MEALS', 'ARCHIVES_PLAN'] as const

export const MIN_MENU_VARIANTS = 1

export const MAX_EXCLUDED_CANDIDATES_PER_SLOT = 30

export const MAX_TIMEZONE_LENGTH = 64

export const PLAN_CONFIG_SCHEMA_VERSION = 1

export const PLAN_SNAPSHOT_SCHEMA_VERSION = 1

export const QUICK_MINUTES = [15, 30, 45] as const

export const BUDGET_TIERS = ['LOW', 'MEDIUM'] as const

export const PANTRY_MODES = ['STRICT', 'FLEXIBLE'] as const

export const PLAN_LIST_FILTERS = [
  'open',
  'saved',
  'drafts',
  'archived',
  'all',
] as const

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
  _count: { select: { participants: true, meals: true } },
} satisfies Prisma.MealPlanSelect

export const MEAL_REVIEW_REASON_CODES = [
  'BLOCKED_BY_RESTRICTION',
  'NEEDS_VERIFICATION',
  'PERSON_NOT_CHECKED',
  'PLAN_ARCHIVED',
  'RECIPE_NOT_PUBLISHED',
] as const

export const MEAL_WARNING_CODES = [
  'NO_RESTRICTIONS_CHECKED',
  'EXTRA_PORTIONS_NOT_CHECKED',
] as const

export const MEAL_CHECK_STATUSES = ['CHECKED', 'NOT_CHECKED'] as const

export const SHOPPING_DEPARTMENTS = [
  'PRODUCE',
  'MEAT_FISH',
  'DAIRY_EGGS',
  'BAKERY',
  'GRAINS_PASTA_LEGUMES',
  'PANTRY',
  'OTHER',
] as const

export const FOOD_GROUP_DEPARTMENTS: ReadonlyMap<string, ShoppingDepartment> =
  new Map([
    ['veg', 'PRODUCE'],
    ['vegetable', 'PRODUCE'],
    ['fruit', 'PRODUCE'],
    ['herb', 'PRODUCE'],
    ['soy', 'PRODUCE'],
    ['meat', 'MEAT_FISH'],
    ['poultry', 'MEAT_FISH'],
    ['fish', 'MEAT_FISH'],
    ['shellfish', 'MEAT_FISH'],
    ['processed', 'MEAT_FISH'],
    ['dairy', 'DAIRY_EGGS'],
    ['egg', 'DAIRY_EGGS'],
    ['bread', 'BAKERY'],
    ['grain', 'GRAINS_PASTA_LEGUMES'],
    ['pasta', 'GRAINS_PASTA_LEGUMES'],
    ['legume', 'GRAINS_PASTA_LEGUMES'],
    ['pantry', 'PANTRY'],
    ['sauce', 'PANTRY'],
    ['spice', 'PANTRY'],
    ['nut_seed', 'PANTRY'],
  ])

export const SHOPPING_MARK_STATES = [
  'COLLECTED',
  'ALREADY_HAVE',
  'EXCLUDED',
] as const satisfies readonly ShoppingMarkState[]

export const SHOPPING_MARK_MAX_GRAMS = 10_000_000

export const SHOPPING_ITEM_LIMITS = {
  perPlan: 100,
  nameMaxLength: 80,
  quantityMaxLength: 40,
} as const
