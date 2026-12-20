import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useShoppingList } from '@/api/queries/useShoppingList'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'

import { ShoppingItemRow } from './ShoppingItemRow'
import { styles } from './ShoppingList.styles'
import { ShoppingReviewNotice } from './ShoppingReviewNotice'
import { findMealsToReview } from './utils'

export function ShoppingListContent({ planId }: { planId: string }) {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const listQuery = useShoppingList(planId)
  useRefetchOnForeground(listQuery.refetch)

  return (
    <QueryContent
      query={listQuery}
      failureMessage={t('shopping-failure')}
      retryLabel={t('retry')}
    >
      {({ meals, items }) => {
        const mealsToReview = findMealsToReview(meals)
        return (
          <>
            {mealsToReview.length > 0 ? (
              <ShoppingReviewNotice
                meals={mealsToReview}
                onOpenMeal={(mealId) =>
                  router.push({
                    pathname: '/cook/[planId]/[mealId]',
                    params: { planId, mealId },
                  })
                }
              />
            ) : null}
            {items.length === 0 ? (
              <Text variant="body" color="textMuted">
                {t('shopping-empty')}
              </Text>
            ) : (
              <View style={styles.list}>
                {items.map((item) => (
                  <ShoppingItemRow
                    key={`${item.foodKey}-${item.form}`}
                    item={item}
                    meals={meals}
                  />
                ))}
              </View>
            )}
          </>
        )
      }}
    </QueryContent>
  )
}
