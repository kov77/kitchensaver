import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ShoppingListMeal } from '@/api/types'
import { Text } from '@/components/atoms/Text'

import { styles } from './ShoppingList.styles'
import { useSlotLabel } from './useSlotLabel'

type ShoppingReviewNoticeProps = {
  meals: readonly ShoppingListMeal[]
  onOpenMeal: (mealId: string) => void
}

export function ShoppingReviewNotice({
  meals,
  onOpenMeal,
}: ShoppingReviewNoticeProps) {
  const { t } = useTranslation('plan')
  const labelSlot = useSlotLabel()

  return (
    <View accessibilityRole="alert" style={styles.notice}>
      <Text variant="button" color="warning">
        {t('shopping-notice-title')}
      </Text>
      <Text variant="body">{t('shopping-notice-body')}</Text>
      {meals.map((meal) => (
        <Pressable
          key={meal.mealId}
          accessibilityRole="button"
          accessibilityLabel={labelSlot(meal)}
          accessibilityHint={t('shopping-notice-hint')}
          onPress={() => onOpenMeal(meal.mealId)}
          style={styles.noticeMeal}
        >
          <Text variant="button">{labelSlot(meal)}</Text>
          {meal.instructionsWithheld ? (
            <Text variant="subtitle" color="warning">
              {t('shopping-meal-withheld')}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  )
}
