import type {
  MEAL_CHECK_STATUSES,
  MEAL_REVIEW_REASON_CODES,
  MEAL_WARNING_CODES,
  SHOPPING_DEPARTMENTS,
} from './constants.js'

export type MealReviewReasonCode = (typeof MEAL_REVIEW_REASON_CODES)[number]

export type MealWarningCode = (typeof MEAL_WARNING_CODES)[number]

export type MealCheckStatus = (typeof MEAL_CHECK_STATUSES)[number]

export type ShoppingDepartment = (typeof SHOPPING_DEPARTMENTS)[number]
