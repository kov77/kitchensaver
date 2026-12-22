import type { ParseKeys } from 'i18next'

import type {
  CandidateWarningCode,
  CreatePlanBody,
  FoodForm,
  MealType,
  MenuVariant,
  PlanStatus,
  QuickMinutes,
  UnfilledMenuSlot,
} from '@/api/types'

import type { CookingTime, MenuChoice } from './types'

type PlanKey = ParseKeys<'plan'>

export const MEAL_TYPES: readonly MealType[] = [
  'BREAKFAST',
  'LUNCH',
  'DINNER',
  'SNACK',
]

export const PLAN_DAYS = ['1', '3', '7'] as const

export const COOKING_TIMES = ['ANY', '15', '30', '45'] as const

export const DEFAULT_COOKING_TIME: CookingTime = 'ANY'

export const COOKING_TIME_MINUTES: Record<CookingTime, QuickMinutes | null> = {
  ANY: null,
  '15': 15,
  '30': 30,
  '45': 45,
}

export const MAX_EXTRA_PORTIONS = 20

export const DEFAULT_EXTRA_PORTIONS = 1

export const START_DATE_YEARS_AHEAD = 1

export const PLAN_STEP = {
  PEOPLE: 'people',
  WHEN: 'when',
  OPTIONS: 'options',
} as const

export const PLAN_STEPS = [PLAN_STEP.PEOPLE, PLAN_STEP.WHEN] as const

export const CANDIDATE_WARNING_KEYS = {
  PORTION_BOUNDED: 'warning-PORTION_BOUNDED',
  NO_RESTRICTIONS_CHECKED: 'warning-NO_RESTRICTIONS_CHECKED',
  EXTRA_PORTIONS_NOT_CHECKED: 'warning-EXTRA_PORTIONS_NOT_CHECKED',
} as const satisfies Record<CandidateWarningCode, PlanKey>

export const DEFAULT_MEAL_TYPES: readonly MealType[] = ['DINNER']

export const NEUTRAL_MODES: NonNullable<CreatePlanBody['modes']> = {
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
  NO_NEW_RECIPE: 'menu-unfilled-NO_NEW_RECIPE',
  LOCKED_RECIPE_NOT_ELIGIBLE: 'menu-unfilled-LOCKED_RECIPE_NOT_ELIGIBLE',
}

export const COOKING_TIME_LABEL_KEYS: Record<CookingTime, PlanKey> = {
  ANY: 'cooking-time-ANY',
  '15': 'cooking-time-15',
  '30': 'cooking-time-30',
  '45': 'cooking-time-45',
}

export const EMPTY_MENU_CHOICE: MenuChoice = {
  emphasis: null,
  stored: null,
  day: null,
  swaps: {},
}

export const MAX_EXCLUDED_CANDIDATES_PER_SLOT = 30

export const DAY_STRIP = {
  scrollShare: 0.75,
  scrollThrottleMs: 16,
  edgeTolerance: 1,
} as const
