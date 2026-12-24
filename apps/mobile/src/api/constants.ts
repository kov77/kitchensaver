export const ME_QUERY_KEY = ['me'] as const
export const PEOPLE_QUERY_KEY = ['people'] as const
export const PEOPLE_LIST_QUERY_KEY = [...PEOPLE_QUERY_KEY, 'list'] as const
export const PERSON_QUERY_KEY = [...PEOPLE_QUERY_KEY, 'detail'] as const
export const BODY_PARAMETERS_NOT_FOUND_CODE = 'BODY_PARAMETERS_NOT_FOUND'
export const PLANS_QUERY_KEY = ['plans'] as const
export const PLANS_LIST_QUERY_KEY = [...PLANS_QUERY_KEY, 'list'] as const
export const PLAN_MEAL_KEY_PART = 'meal'
export const RECIPE_MARKS_QUERY_KEY = ['recipe-marks'] as const
export const RECIPE_PREVIEWS_QUERY_KEY = ['recipe-previews'] as const
export const PRODUCT_CONFIRMATIONS_QUERY_KEY = [
  'product-confirmations',
] as const
export const CLIENT_REQUEST_ID_HEADER = 'X-Client-Request-Id'

export const CACHED_READ_STALE_MS = 30_000
