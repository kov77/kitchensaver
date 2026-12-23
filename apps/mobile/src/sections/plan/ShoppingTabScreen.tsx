import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlans } from '@/api/queries/usePlans'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { ChipCarousel } from '@/components/molecules/ChipCarousel'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'

import { AddManualItemButton } from './AddManualItemButton'
import { ShoppingListContent } from './ShoppingListContent'
import { getPlanTitle, listShoppablePlans } from './utils'

export function ShoppingTabScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const { data, isError, isFetching, refetch } = usePlans()
  const [chosenPlanId, setChosenPlanId] = useState<string | null>(null)
  const plans = data?.pages.flatMap(({ items }) => items)
  const shoppable = plans ? listShoppablePlans(plans, new Date()) : []
  const plan = shoppable.find(({ id }) => id === chosenPlanId) ?? shoppable[0]

  return (
    <AppScreen>
      <ScreenHeader
        title={t('shopping-title')}
        info={t('shopping-info')}
        actions={plan ? <AddManualItemButton planId={plan.id} /> : null}
      />
      {!plans && isError ? (
        <LoadFailure
          message={t('list-failure')}
          retryLabel={t('retry')}
          isRetrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : null}
      {!plans && !isError ? <Spinner /> : null}
      {plans && !plan ? (
        <>
          <Text variant="body" color="textMuted">
            {t('shopping-tab-empty')}
          </Text>
          <Button
            title={t('shopping-tab-open-plans')}
            variant="secondary"
            onPress={() => router.navigate('/')}
          />
        </>
      ) : null}
      {plan ? (
        <>
          <ChipCarousel
            testID="shopping-plans"
            options={shoppable.map((shoppablePlan) => ({
              value: shoppablePlan.id,
              label: getPlanTitle(shoppablePlan),
            }))}
            value={plan.id}
            previousLabel={t('shopping-plans-previous')}
            nextLabel={t('shopping-plans-next')}
            onChange={setChosenPlanId}
          />
          <ShoppingListContent key={plan.id} planId={plan.id} />
        </>
      ) : null}
    </AppScreen>
  )
}
