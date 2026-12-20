import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { usePlans } from '@/api/queries/usePlans'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { formatPlanPeriod } from '@/utils/dates'

import { ShoppingListContent } from './ShoppingListContent'
import { findCurrentPlan } from './utils'

export function ShoppingTabScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const { data, isError, isFetching, refetch } = usePlans()
  const plans = data?.pages.flatMap(({ items }) => items)
  const currentPlan = plans ? findCurrentPlan(plans, new Date()) : undefined

  return (
    <AppScreen>
      <ScreenHeader
        title={t('shopping-title')}
        subtitle={
          currentPlan
            ? t('shopping-tab-plan', {
                period: formatPlanPeriod(
                  currentPlan.periodStart,
                  currentPlan.days,
                ),
              })
            : t('shopping-subtitle')
        }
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
      {plans && !currentPlan ? (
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
      {currentPlan ? <ShoppingListContent planId={currentPlan.id} /> : null}
    </AppScreen>
  )
}
