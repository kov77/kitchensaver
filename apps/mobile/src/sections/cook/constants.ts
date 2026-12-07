import type { ParseKeys } from 'i18next'

import type { MealWarningCode } from '@/api/types'

type CookKey = ParseKeys<'cook'>

export const WARNING_KEYS = {
  NO_RESTRICTIONS_CHECKED: 'warning-NO_RESTRICTIONS_CHECKED',
  EXTRA_PORTIONS_NOT_CHECKED: 'warning-EXTRA_PORTIONS_NOT_CHECKED',
} as const satisfies Record<MealWarningCode, CookKey>
