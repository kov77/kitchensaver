import i18next from 'i18next'

import type { AllergenBadge } from '@/api/types'
import { ALLERGEN_LABEL_KEY_BY_CODE } from '@/core/constants'

export function describeAllergens(codes: readonly string[]) {
  return codes
    .map((code) => {
      const labelKey = ALLERGEN_LABEL_KEY_BY_CODE.get(code)
      return labelKey ? i18next.t(labelKey) : code
    })
    .join(', ')
}

export function summarizeAllergens(badges: readonly AllergenBadge[]) {
  return {
    contains: [...new Set(badges.flatMap(({ allergens }) => allergens))],
    mayContain: [
      ...new Set(
        badges.flatMap(({ mayContainAllergens }) => mayContainAllergens),
      ),
    ],
    possible: [
      ...new Set(badges.flatMap(({ possibleAllergens }) => possibleAllergens)),
    ],
    hasUnverified: badges.some(
      ({ unverifiedIngredientIds }) => unverifiedIngredientIds.length > 0,
    ),
  }
}
