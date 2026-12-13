import type { ParseKeys } from 'i18next'

import type {
  BudgetTier,
  CandidateWarningCode,
  FoodForm,
  MealType,
  MenuVariant,
  PantryMode,
  PlanStatus,
  QuickMinutes,
  UnfilledMenuSlot,
} from '@/api/types'

import type { FlowStep, PlanModesDraft } from './types'

type PlanKey = ParseKeys<'plan'>

export const MEAL_TYPES: readonly MealType[] = [
  'BREAKFAST',
  'LUNCH',
  'DINNER',
  'SNACK',
]

export const PLAN_DAYS = ['1', '3', '7'] as const

export const QUICK_MINUTES: readonly QuickMinutes[] = [15, 30, 45]

export const BUDGET_TIERS: readonly BudgetTier[] = ['LOW', 'MEDIUM']

export const PANTRY_MODES: readonly PantryMode[] = ['STRICT', 'FLEXIBLE']

export const MAX_EXTRA_PORTIONS = 20

export const DEFAULT_EXTRA_PORTIONS = 1

export const START_DATE_YEARS_AHEAD = 1

export const PLAN_STEP = {
  PEOPLE: 'people',
  WHEN: 'when',
  PRIORITIES: 'priorities',
  OPTIONS: 'options',
} as const

export const PLAN_STEPS = [
  PLAN_STEP.PEOPLE,
  PLAN_STEP.WHEN,
  PLAN_STEP.PRIORITIES,
] as const

export const PREVIOUS_STEP: Record<FlowStep, FlowStep> = {
  [PLAN_STEP.PEOPLE]: PLAN_STEP.PEOPLE,
  [PLAN_STEP.WHEN]: PLAN_STEP.PEOPLE,
  [PLAN_STEP.PRIORITIES]: PLAN_STEP.WHEN,
  [PLAN_STEP.OPTIONS]: PLAN_STEP.PRIORITIES,
}

export const CANDIDATE_WARNING_KEYS = {
  PORTION_BOUNDED: 'warning-PORTION_BOUNDED',
  NO_RESTRICTIONS_CHECKED: 'warning-NO_RESTRICTIONS_CHECKED',
  EXTRA_PORTIONS_NOT_CHECKED: 'warning-EXTRA_PORTIONS_NOT_CHECKED',
} as const satisfies Record<CandidateWarningCode, PlanKey>

export const DEFAULT_MEAL_TYPES: readonly MealType[] = ['DINNER']

export const DEFAULT_MODES: PlanModesDraft = {
  maxCookingMinutes: null,
  budgetTier: null,
  pantryMode: null,
  macroFit: false,
  variety: false,
  prepAhead: false,
}

export const DAYS_LABEL_KEYS: Record<(typeof PLAN_DAYS)[number], PlanKey> = {
  '1': 'days-1',
  '3': 'days-3',
  '7': 'days-7',
}

export const MEAL_LABEL_KEYS: Record<MealType, PlanKey> = {
  BREAKFAST: 'meal-BREAKFAST',
  LUNCH: 'meal-LUNCH',
  DINNER: 'meal-DINNER',
  SNACK: 'meal-SNACK',
}

export const PLAN_STATUS_LABEL_KEYS: Record<PlanStatus, PlanKey> = {
  DRAFT: 'status-DRAFT',
  SAVED: 'status-SAVED',
  ACTIVE: 'status-ACTIVE',
  ARCHIVED: 'status-ARCHIVED',
}

export const FOOD_FORM_LABEL_KEYS: Record<FoodForm, PlanKey> = {
  RAW: 'form-RAW',
  COOKED: 'form-COOKED',
  DRIED: 'form-DRIED',
  CANNED_DRAINED: 'form-CANNED_DRAINED',
  CANNED_WITH_LIQUID: 'form-CANNED_WITH_LIQUID',
  FROZEN: 'form-FROZEN',
  READY: 'form-READY',
}

export const VARIANT_EMPHASIS_LABEL_KEYS: Record<
  MenuVariant['emphasis'],
  PlanKey
> = {
  BALANCED: 'menu-emphasis-BALANCED',
  VARIETY: 'menu-emphasis-VARIETY',
  REUSE: 'menu-emphasis-REUSE',
}

export const UNFILLED_REASON_LABEL_KEYS: Record<
  UnfilledMenuSlot['reason'],
  PlanKey
> = {
  NO_ELIGIBLE_RECIPE: 'menu-unfilled-NO_ELIGIBLE_RECIPE',
  LOCKED_RECIPE_NOT_ELIGIBLE: 'menu-unfilled-LOCKED_RECIPE_NOT_ELIGIBLE',
}

export const QUICK_LABEL_KEYS: Record<QuickMinutes, PlanKey> = {
  15: 'quick-15',
  30: 'quick-30',
  45: 'quick-45',
}

export const BUDGET_LABEL_KEYS: Record<BudgetTier, PlanKey> = {
  LOW: 'budget-LOW',
  MEDIUM: 'budget-MEDIUM',
}

export const PANTRY_LABEL_KEYS: Record<PantryMode, PlanKey> = {
  STRICT: 'pantry-STRICT',
  FLEXIBLE: 'pantry-FLEXIBLE',
}
