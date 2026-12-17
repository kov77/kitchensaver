import type { UseQueryResult } from '@tanstack/react-query'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ConfirmableFood } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'

import { ConfirmableFoodCard } from './ConfirmableFoodCard'
import { styles } from './ProductCard.styles'

type ConfirmableFoodsSectionProps = {
  query: UseQueryResult<{ items: ConfirmableFood[] }>
  confirmedFoodKeys: ReadonlySet<string>
  onConfirm: (foodKey: string) => void
}

export function ConfirmableFoodsSection({
  query,
  confirmedFoodKeys,
  onConfirm,
}: ConfirmableFoodsSectionProps) {
  const { t } = useTranslation('products')

  return (
    <>
      <ScreenHeader title={t('foods-title')} />
      <QueryContent
        query={query}
        failureMessage={t('failure')}
        retryLabel={t('retry')}
      >
        {({ items }) => {
          const unconfirmed = items.filter(
            ({ foodKey }) => !confirmedFoodKeys.has(foodKey),
          )
          return (
            <>
              {unconfirmed.length === 0 ? (
                <Text variant="body" color="textMuted">
                  {t('foods-empty')}
                </Text>
              ) : null}
              <View style={styles.list}>
                {unconfirmed.map((food) => (
                  <ConfirmableFoodCard
                    key={food.foodKey}
                    food={food}
                    onConfirm={() => onConfirm(food.foodKey)}
                  />
                ))}
              </View>
            </>
          )
        }}
      </QueryContent>
    </>
  )
}
