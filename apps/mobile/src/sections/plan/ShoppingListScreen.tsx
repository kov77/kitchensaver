import { useLocalSearchParams, useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useShoppingList } from '@/api/queries/useShoppingList'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'

import { ShoppingItemRow } from './ShoppingItemRow'
import { styles } from './ShoppingList.styles'
import { ShoppingReviewNotice } from './ShoppingReviewNotice'
import { findMealsToReview } from './utils'

export function ShoppingListScreen() {
  const { t } = useTranslation('plan')
  const { planId } = useLocalSearchParams<{ planId: string }>()
  const router = useRouter()
  const listQuery = useShoppingList(planId)
  useRefetchOnForeground(listQuery.refetch)
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))

  return (
    <AppScreen>
      <ScreenHeader
        title={t('shopping-title')}
        subtitle={t('shopping-subtitle')}
      />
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
      <Button title={t('back')} variant="secondary" onPress={leave} />
    </AppScreen>
  )
}
