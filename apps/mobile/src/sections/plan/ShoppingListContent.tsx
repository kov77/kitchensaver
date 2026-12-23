import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useShoppingList } from '@/api/queries/useShoppingList'
import { Text } from '@/components/atoms/Text'
import { ChipCarousel } from '@/components/molecules/ChipCarousel'
import { QueryContent } from '@/components/molecules/QueryContent'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'

import { SHOPPING_DEPARTMENT_LABEL_KEYS, SHOPPING_TABS } from './constants'
import { ManualItemsSection } from './ManualItemsSection'
import { ShoppingDoneSection } from './ShoppingDoneSection'
import { ShoppingItemRow } from './ShoppingItemRow'
import { styles } from './ShoppingList.styles'
import { ShoppingReviewNotice } from './ShoppingReviewNotice'
import type { ShoppingTab } from './types'
import {
  chooseShoppingTab,
  filterShoppingTab,
  findMealsToReview,
  groupShoppingItems,
} from './utils'

export function ShoppingListContent({ planId }: { planId: string }) {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const listQuery = useShoppingList(planId)
  const [chosenTab, setChosenTab] = useState<ShoppingTab>(SHOPPING_TABS.ALL)

  const describeTab = (tab: ShoppingTab) => {
    if (tab === SHOPPING_TABS.ALL) return t('shopping-tab-all')
    if (tab === SHOPPING_TABS.OWN) return t('shopping-own-title')
    return t(SHOPPING_DEPARTMENT_LABEL_KEYS[tab])
  }
  useRefetchOnForeground(listQuery.refetch)

  return (
    <QueryContent
      query={listQuery}
      failureMessage={t('shopping-failure')}
      retryLabel={t('retry')}
    >
      {({ meals, items, manualItems }) => {
        const mealsToReview = findMealsToReview(meals)
        const { tabs, tab } = chooseShoppingTab(items, chosenTab)
        const { departments, done } = groupShoppingItems(
          filterShoppingTab(items, tab),
        )
        const isAll = tab === SHOPPING_TABS.ALL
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
            <ChipCarousel
              testID="shopping-departments"
              options={tabs.map((value) => ({
                value,
                label: describeTab(value),
              }))}
              value={tab}
              previousLabel={t('shopping-tabs-previous')}
              nextLabel={t('shopping-tabs-next')}
              onChange={setChosenTab}
            />
            {items.length === 0 && tab !== SHOPPING_TABS.OWN ? (
              <Text variant="body" color="textMuted">
                {t('shopping-empty')}
              </Text>
            ) : null}
            {departments.map(({ department, items: departmentItems }) => (
              <View key={department} style={styles.section}>
                {isAll ? (
                  <Text variant="button" accessibilityRole="header">
                    {t(SHOPPING_DEPARTMENT_LABEL_KEYS[department])}
                  </Text>
                ) : null}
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
            {isAll || tab === SHOPPING_TABS.OWN ? (
              <ManualItemsSection planId={planId} items={manualItems} />
            ) : null}
          </>
        )
      }}
    </QueryContent>
  )
}
