import { useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useLeaveScreen } from '@/core/useLeaveScreen'

import { AddManualItemButton } from './AddManualItemButton'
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
      <ScreenHeader
        title={t('shopping-title')}
        info={t('shopping-info')}
        back={{ label: t('back'), onPress: goBack }}
        actions={<AddManualItemButton planId={planId} />}
      />
      <ShoppingListContent planId={planId} />
    </AppScreen>
  )
}
