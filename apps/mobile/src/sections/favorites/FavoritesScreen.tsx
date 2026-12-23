import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { RecipeMarkValue } from '@/api/types'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { Tabs } from '@/components/molecules/Tabs'
import { AppScreen } from '@/components/templates/AppScreen'

import { RECIPE_MARK_ORDER, RECIPE_MARK_TABS } from './constants'
import { RecipeMarkList } from './RecipeMarkList'

export function FavoritesScreen() {
  const { t } = useTranslation('favorites')
  const [mark, setMark] = useState<RecipeMarkValue>('FAVORITE')
  const { infoKey, emptyKey } = RECIPE_MARK_TABS[mark]

  return (
    <AppScreen>
      <ScreenHeader title={t('title')} info={t(infoKey)} />
      <Tabs
        tabs={RECIPE_MARK_ORDER.map((value) => ({
          value,
          label: t(RECIPE_MARK_TABS[value].labelKey),
        }))}
        value={mark}
        onChange={setMark}
      />
      <RecipeMarkList key={mark} mark={mark} emptyText={t(emptyKey)} />
    </AppScreen>
  )
}
