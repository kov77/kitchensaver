import type { ParseKeys } from 'i18next'

import type { RecipeMarkValue } from '@/api/types'

type FavoritesKey = ParseKeys<'favorites'>

export const RECIPE_MARK_TABS: Record<
  RecipeMarkValue,
  { labelKey: FavoritesKey; infoKey: FavoritesKey; emptyKey: FavoritesKey }
> = {
  FAVORITE: {
    labelKey: 'tab-favorites',
    infoKey: 'info',
    emptyKey: 'empty',
  },
  NOT_FOR_ME: {
    labelKey: 'not-for-me-title',
    infoKey: 'not-for-me-info',
    emptyKey: 'not-for-me-empty',
  },
}

export const RECIPE_MARK_ORDER: readonly RecipeMarkValue[] = [
  'FAVORITE',
  'NOT_FOR_ME',
]
