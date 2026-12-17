import { useLocalSearchParams, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { useConfirmableFoods } from '@/api/queries/useConfirmableFoods'
import { useConfirmProduct } from '@/api/queries/useConfirmProduct'
import { useProductConfirmations } from '@/api/queries/useProductConfirmations'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { getErrorMessage } from '@/utils/errors'

import { ConfirmProductForm } from './ConfirmProductForm'
import { buildConfirmProductBody, toFormValues } from './utils'

export function ConfirmProductScreen() {
  const { t } = useTranslation('products')
  const router = useRouter()
  const { foodKey } = useLocalSearchParams<{ foodKey: string }>()
  const foods = useConfirmableFoods()
  const confirmations = useProductConfirmations()
  const confirmProduct = useConfirmProduct()

  const leave = () =>
    router.canGoBack() ? router.back() : router.replace('/my-products')

  return (
    <AppScreen>
      <QueryContent
        query={foods}
        failureMessage={t('failure')}
        retryLabel={t('retry')}
      >
        {({ items: foodItems }) => (
          <QueryContent
            query={confirmations}
            failureMessage={t('failure')}
            retryLabel={t('retry')}
          >
            {({ items: confirmationItems }) => {
              const food = foodItems.find(
                ({ foodKey: itemKey }) => itemKey === foodKey,
              )
              const confirmation = confirmationItems.find(
                ({ foodKey: itemKey }) => itemKey === foodKey,
              )
              if (!food) {
                return (
                  <Text variant="body" color="warning">
                    {t('form-unavailable')}
                  </Text>
                )
              }
              return (
                <>
                  <ScreenHeader
                    title={t('form-title', { title: food.name })}
                    subtitle={t('form-intro')}
                  />
                  <ConfirmProductForm
                    defaultValues={toFormValues(confirmation)}
                    isSubmitting={confirmProduct.isPending}
                    errorMessage={
                      confirmProduct.error
                        ? getErrorMessage(confirmProduct.error)
                        : null
                    }
                    onSubmit={(values) =>
                      confirmProduct.mutate(
                        buildConfirmProductBody(food.foodKey, values),
                        { onSuccess: leave },
                      )
                    }
                  />
                </>
              )
            }}
          </QueryContent>
        )}
      </QueryContent>
      <Button title={t('back')} variant="secondary" onPress={leave} />
    </AppScreen>
  )
}
