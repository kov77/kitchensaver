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

export function describeDishWarnings(
  badges: readonly AllergenBadge[],
  noteCount: number,
) {
  const { contains, mayContain, possible, hasUnverified } =
    summarizeAllergens(badges)
  const uncertain = [...new Set([...mayContain, ...possible])]
  const named =
    contains.length > 0
      ? i18next.t('common:dish-warnings-contains', {
          list: describeAllergens(contains),
        })
      : uncertain.length > 0
        ? i18next.t('common:dish-warnings-may-contain', {
            list: describeAllergens(uncertain),
          })
        : null
  const hiddenCount =
    noteCount +
    (hasUnverified ? 1 : 0) +
    (contains.length > 0 && uncertain.length > 0 ? 1 : 0)
  if (named === null && hiddenCount === 0) return null
  return [
    named,
    hiddenCount > 0
      ? i18next.t('common:dish-warnings-notes', { count: hiddenCount })
      : null,
    i18next.t('common:dish-warnings-details'),
  ]
    .filter(Boolean)
    .join(' · ')
}
