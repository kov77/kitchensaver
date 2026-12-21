import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'

import { PlanSection } from './PlanSection'

export function PlansScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()

  return (
    <AppScreen>
      <ScreenHeader title={t('list-title')} subtitle={t('list-subtitle')} />
      <PlanSection
        status="saved"
        title={t('list-saved-title')}
        emptyText={t('list-empty')}
      />
      <PlanSection status="drafts" title={t('list-drafts-title')} />
      <Button
        title={t('list-create')}
        onPress={() => router.push('/create-plan')}
      />
    </AppScreen>
  )
}
