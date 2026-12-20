import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { useConfirmableFoods } from '@/api/queries/useConfirmableFoods'
import { useProductConfirmations } from '@/api/queries/useProductConfirmations'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'

import { ConfirmableFoodsSection } from './ConfirmableFoodsSection'
import { ConfirmedProductsSection } from './ConfirmedProductsSection'

export function MyProductsScreen() {
  const { t } = useTranslation('products')
  const router = useRouter()
  const foods = useConfirmableFoods()
  const confirmations = useProductConfirmations()
  useRefetchOnForeground(foods.refetch)
  useRefetchOnForeground(confirmations.refetch)

  const { goBack } = useLeaveScreen('/account')

  const openForm = (foodKey: string) =>
    router.push({ pathname: '/confirm-product/[foodKey]', params: { foodKey } })

  return (
    <AppScreen>
      <BackHeader label={t('back')} onBack={goBack} />
      <ScreenHeader title={t('title')} subtitle={t('subtitle')} />
      <Text variant="body" color="textMuted">
        {t('notice')}
      </Text>
      <QueryContent
        query={confirmations}
        failureMessage={t('failure')}
        retryLabel={t('retry')}
      >
        {({ items }) => (
          <>
            <ConfirmedProductsSection
              confirmations={items}
              catalog={{ status: foods.status, foods: foods.data?.items }}
              onUpdate={openForm}
            />
            <ConfirmableFoodsSection
              query={foods}
              confirmedFoodKeys={new Set(items.map(({ foodKey }) => foodKey))}
              onConfirm={openForm}
            />
          </>
        )}
      </QueryContent>
    </AppScreen>
  )
}
