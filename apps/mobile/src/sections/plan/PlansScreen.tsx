import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlans } from '@/api/queries/usePlans'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'

import { PlanCard } from './PlanCard'
import { styles } from './PlansScreen.styles'

export function PlansScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const {
    data,
    isError,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = usePlans()

  const plans = data?.pages.flatMap(({ items }) => items)

  return (
    <AppScreen>
      <ScreenHeader title={t('list-title')} subtitle={t('list-subtitle')} />
      {!plans && isError ? (
        <LoadFailure
          message={t('list-failure')}
          retryLabel={t('retry')}
          isRetrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : null}
      {!plans && !isError ? <Spinner /> : null}
      {plans?.length === 0 ? (
        <Text variant="body" color="textMuted">
          {t('list-empty')}
        </Text>
      ) : null}
      {plans ? (
        <View style={styles.list}>
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              onPress={() =>
                router.push({
                  pathname: '/plan/[planId]',
                  params: { planId: plan.id },
                })
              }
            />
          ))}
        </View>
      ) : null}
      {hasNextPage ? (
        <Button
          title={t('list-load-more')}
          variant="secondary"
          isLoading={isFetchingNextPage}
          onPress={() => void fetchNextPage()}
        />
      ) : null}
      {plans ? (
        <Button
          title={t('list-create')}
          onPress={() => router.push('/create-plan')}
        />
      ) : null}
    </AppScreen>
  )
}
