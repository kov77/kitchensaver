import type { ParseKeys } from 'i18next'

import type {
  CandidateWarningCode,
  CreatePlanBody,
  FoodForm,
  MealType,
  MenuVariant,
  PlanListFilter,
  PlanStatus,
  QuickMinutes,
  ShoppingDepartment,
  ShoppingMarkState,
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

export const SHOPPING_DEPARTMENTS: readonly ShoppingDepartment[] = [
  'PRODUCE',
  'MEAT_FISH',
  'DAIRY_EGGS',
  'BAKERY',
  'GRAINS_PASTA_LEGUMES',
  'PANTRY',
  'OTHER',
]

export const SHOPPING_DEPARTMENT_LABEL_KEYS: Record<
  ShoppingDepartment,
  PlanKey
> = {
  PRODUCE: 'shopping-department-PRODUCE',
  MEAT_FISH: 'shopping-department-MEAT_FISH',
  DAIRY_EGGS: 'shopping-department-DAIRY_EGGS',
  BAKERY: 'shopping-department-BAKERY',
  GRAINS_PASTA_LEGUMES: 'shopping-department-GRAINS_PASTA_LEGUMES',
  PANTRY: 'shopping-department-PANTRY',
  OTHER: 'shopping-department-OTHER',
}

export const SHOPPING_MARK_STATES: readonly ShoppingMarkState[] = [
  'COLLECTED',
  'ALREADY_HAVE',
  'EXCLUDED',
]

export const SHOPPING_MARK_ACTION_KEYS: Record<ShoppingMarkState, PlanKey> = {
  COLLECTED: 'shopping-mark-COLLECTED',
  ALREADY_HAVE: 'shopping-mark-ALREADY_HAVE',
  EXCLUDED: 'shopping-mark-EXCLUDED',
}

export const SHOPPING_DONE_TITLE_KEYS: Record<ShoppingMarkState, PlanKey> = {
  COLLECTED: 'shopping-done-COLLECTED',
  ALREADY_HAVE: 'shopping-done-ALREADY_HAVE',
  EXCLUDED: 'shopping-done-EXCLUDED',
}

export const SHOPPING_SHORTFALL_KEYS: Record<
  Exclude<ShoppingMarkState, 'EXCLUDED'>,
  PlanKey
> = {
  COLLECTED: 'shopping-shortfall-COLLECTED',
  ALREADY_HAVE: 'shopping-shortfall-ALREADY_HAVE',
}

export const SHOPPING_HAVE_GRAMS = {
  min: 0.1,
  max: 10_000_000,
  decimals: 1,
} as const

export const MANUAL_ITEM_LIMITS = {
  nameMaxLength: 80,
  quantityMaxLength: 40,
} as const

export const PLAN_LIST_TABS = {
  saved: { labelKey: 'list-saved-title', emptyKey: 'list-empty' },
  drafts: { labelKey: 'list-drafts-title', emptyKey: 'list-drafts-empty' },
} as const satisfies Record<
  Extract<PlanListFilter, 'saved' | 'drafts'>,
  { labelKey: PlanKey; emptyKey: PlanKey }
>

export const CHANGED_MEAL_HIGHLIGHT_MS = 4000

export const SHOPPING_TABS = { ALL: 'ALL', OWN: 'OWN' } as const
