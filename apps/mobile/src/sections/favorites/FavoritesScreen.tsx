import { useTranslation } from 'react-i18next'

import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'

import { RecipeMarkList } from './RecipeMarkList'

export function FavoritesScreen() {
  const { t } = useTranslation('favorites')

  return (
    <AppScreen>
      <ScreenHeader title={t('title')} subtitle={t('subtitle')} />
      <RecipeMarkList mark="FAVORITE" emptyText={t('empty')} />
      <ScreenHeader
        title={t('not-for-me-title')}
        subtitle={t('not-for-me-subtitle')}
      />
      <RecipeMarkList mark="NOT_FOR_ME" emptyText={t('not-for-me-empty')} />
    </AppScreen>
  )
}
