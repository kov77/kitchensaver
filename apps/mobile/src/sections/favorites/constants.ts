import type { ParseKeys } from 'i18next'

import type { RecipeMarkValue } from '@/api/types'

type FavoritesKey = ParseKeys<'favorites'>

export const RECIPE_MARK_TABS: readonly {
  value: RecipeMarkValue
  labelKey: FavoritesKey
  infoKey: FavoritesKey
  emptyKey: FavoritesKey
}[] = [
  {
    value: 'FAVORITE',
    labelKey: 'tab-favorites',
    infoKey: 'info',
    emptyKey: 'empty',
  },
  {
    value: 'NOT_FOR_ME',
    labelKey: 'not-for-me-title',
    infoKey: 'not-for-me-info',
    emptyKey: 'not-for-me-empty',
  },
]
