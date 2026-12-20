import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { useConfirmableFoods } from '@/api/queries/useConfirmableFoods'
import { useProductConfirmations } from '@/api/queries/useProductConfirmations'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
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

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))

  const openForm = (foodKey: string) =>
    router.push({ pathname: '/confirm-product/[foodKey]', params: { foodKey } })

  return (
    <AppScreen>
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
      <Button title={t('back')} variant="secondary" onPress={leave} />
    </AppScreen>
  )
}
