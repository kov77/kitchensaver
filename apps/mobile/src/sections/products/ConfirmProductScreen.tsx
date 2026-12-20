import { useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { useConfirmableFoods } from '@/api/queries/useConfirmableFoods'
import { useConfirmProduct } from '@/api/queries/useConfirmProduct'
import { useProductConfirmations } from '@/api/queries/useProductConfirmations'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { getErrorMessage } from '@/utils/errors'

import { ConfirmProductForm } from './ConfirmProductForm'
import { buildConfirmProductBody, toFormValues } from './utils'

export function ConfirmProductScreen() {
  const { t } = useTranslation('products')
  const { foodKey } = useLocalSearchParams<{ foodKey: string }>()
  const foods = useConfirmableFoods()
  const confirmations = useProductConfirmations()
  const confirmProduct = useConfirmProduct()

  const { goBack, leave } = useLeaveScreen('/my-products', {
    isBlocked: confirmProduct.isPending,
  })

  return (
    <AppScreen>
      <BackHeader
        label={t('back')}
        isDisabled={confirmProduct.isPending}
        onBack={goBack}
      />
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
    </AppScreen>
  )
}
