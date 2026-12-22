import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useShoppingList } from '@/api/queries/useShoppingList'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'

import { SHOPPING_DEPARTMENT_LABEL_KEYS } from './constants'
import { ManualItemsSection } from './ManualItemsSection'
import { ShoppingDoneSection } from './ShoppingDoneSection'
import { ShoppingItemRow } from './ShoppingItemRow'
import { styles } from './ShoppingList.styles'
import { ShoppingReviewNotice } from './ShoppingReviewNotice'
import { findMealsToReview, groupShoppingItems } from './utils'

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
      {({ meals, items, manualItems }) => {
        const mealsToReview = findMealsToReview(meals)
        const { departments, done } = groupShoppingItems(items)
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
            ) : null}
            {departments.map(({ department, items: departmentItems }) => (
              <View key={department} style={styles.section}>
                <Text variant="button" accessibilityRole="header">
                  {t(SHOPPING_DEPARTMENT_LABEL_KEYS[department])}
                </Text>
                <View style={styles.list}>
                  {departmentItems.map((item) => (
                    <ShoppingItemRow
                      key={`${item.foodKey}-${item.form}`}
                      planId={planId}
                      item={item}
                      meals={meals}
                    />
                  ))}
                </View>
              </View>
            ))}
            {done.map(({ state, items: doneItems }) => (
              <ShoppingDoneSection
                key={state}
                planId={planId}
                state={state}
                items={doneItems}
                meals={meals}
              />
            ))}
            <ManualItemsSection planId={planId} items={manualItems} />
          </>
        )
      }}
    </QueryContent>
  )
}
