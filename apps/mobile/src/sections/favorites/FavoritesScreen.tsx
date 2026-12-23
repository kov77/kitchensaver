import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { RecipeMarkValue } from '@/api/types'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { Tabs } from '@/components/molecules/Tabs'
import { AppScreen } from '@/components/templates/AppScreen'

import { RECIPE_MARK_TABS } from './constants'
import { RecipeMarkList } from './RecipeMarkList'

export function FavoritesScreen() {
  const { t } = useTranslation('favorites')
  const [mark, setMark] = useState<RecipeMarkValue>('FAVORITE')
  const tab =
    RECIPE_MARK_TABS.find(({ value }) => value === mark) ?? RECIPE_MARK_TABS[0]

  return (
    <AppScreen>
      <ScreenHeader
        title={t('title')}
        info={tab ? t(tab.infoKey) : undefined}
      />
      <Tabs
        tabs={RECIPE_MARK_TABS.map(({ value, labelKey }) => ({
          value,
          label: t(labelKey),
        }))}
        value={mark}
        onChange={setMark}
      />
      {tab ? (
        <RecipeMarkList key={mark} mark={mark} emptyText={t(tab.emptyKey)} />
      ) : null}
    </AppScreen>
  )
}
