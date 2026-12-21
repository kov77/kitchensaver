import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlans } from '@/api/queries/usePlans'
import type { PlanListFilter } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { LoadFailure } from '@/components/molecules/LoadFailure'

import { PlanRow } from './PlanRow'
import { styles } from './PlansScreen.styles'

type PlanSectionProps = {
  status: PlanListFilter
  title: string
  emptyText?: string
}

export function PlanSection({ status, title, emptyText }: PlanSectionProps) {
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
  } = usePlans(status)
  const plans = data?.pages.flatMap(({ items }) => items)

  if (!emptyText && !isError && !plans?.length) return null

  return (
    <View style={styles.section}>
      <Text variant="label" accessibilityRole="header">
        {title}
      </Text>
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
          {emptyText}
        </Text>
      ) : null}
      {plans?.map((plan) => (
        <PlanRow
          key={plan.id}
          plan={plan}
          onOpen={() =>
            router.push({
              pathname: '/plan/[planId]',
              params: { planId: plan.id },
            })
          }
        />
      ))}
      {hasNextPage ? (
        <Button
          title={t('list-load-more')}
          variant="secondary"
          isLoading={isFetchingNextPage}
          onPress={() => void fetchNextPage()}
        />
      ) : null}
    </View>
  )
}
