import { useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { BackHeader } from '@/components/molecules/BackHeader'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useLeaveScreen } from '@/core/useLeaveScreen'

import { ShoppingListContent } from './ShoppingListContent'

export function ShoppingListScreen() {
  const { t } = useTranslation('plan')
  const { planId } = useLocalSearchParams<{ planId: string }>()
  const { goBack } = useLeaveScreen({
    pathname: '/plan/[planId]',
    params: { planId },
  })

  return (
    <AppScreen>
      <BackHeader label={t('back')} onBack={goBack} />
      <ScreenHeader
        title={t('shopping-title')}
        subtitle={t('shopping-subtitle')}
      />
      <ShoppingListContent planId={planId} />
    </AppScreen>
  )
}
