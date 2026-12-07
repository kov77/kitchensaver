import type {
  MEAL_CHECK_STATUSES,
  MEAL_REVIEW_REASON_CODES,
  MEAL_WARNING_CODES,
} from './constants.js'

export type MealReviewReasonCode = (typeof MEAL_REVIEW_REASON_CODES)[number]

export type MealWarningCode = (typeof MEAL_WARNING_CODES)[number]

export type MealCheckStatus = (typeof MEAL_CHECK_STATUSES)[number]
