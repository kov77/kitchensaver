import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ShoppingListItem, ShoppingListMeal } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { FoodWithThumbnail } from '@/components/molecules/food/FoodWithThumbnail'

import { FOOD_FORM_LABEL_KEYS } from './constants'
import { styles } from './ShoppingList.styles'
import { useSlotLabel } from './useSlotLabel'
import { findItemReviewMeals } from './utils'

type ShoppingItemRowProps = {
  item: ShoppingListItem
  meals: readonly ShoppingListMeal[]
}

export function ShoppingItemRow({ item, meals }: ShoppingItemRowProps) {
  const { t } = useTranslation('plan')
  const labelSlot = useSlotLabel()
  const { foodKey, name, form, requiredG, optionalG, unmeasured } = item
  const reviewMeals = findItemReviewMeals(item, meals)
  const amounts = [
    requiredG > 0 ? t('shopping-amount', { grams: requiredG }) : null,
    optionalG > 0 ? t('shopping-amount-optional', { grams: optionalG }) : null,
  ].filter(Boolean)
  const title = t('shopping-item-name', {
    name,
    form: t(FOOD_FORM_LABEL_KEYS[form]),
  })
  const check =
    reviewMeals.length > 0
      ? t('shopping-item-check', {
          meals: reviewMeals.map(labelSlot).join('; '),
        })
      : null

  return (
    <View
      accessible
      accessibilityLabel={[
        title,
        ...amounts,
        unmeasured ? t('shopping-unmeasured') : null,
        check,
      ]
        .filter(Boolean)
        .join('. ')}
      style={[styles.item, check ? styles.itemToCheck : null]}
    >
      <FoodWithThumbnail foodKey={foodKey} form={form}>
        <Text variant="button">{title}</Text>
        {amounts.length > 0 ? (
          <Text variant="body">{amounts.join(' + ')}</Text>
        ) : null}
        {unmeasured ? (
          <Text variant="subtitle" color="textMuted">
            {t('shopping-unmeasured')}
          </Text>
        ) : null}
        {check ? (
          <Text variant="subtitle" color="warning">
            {check}
          </Text>
        ) : null}
      </FoodWithThumbnail>
    </View>
  )
}
