import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ShoppingListItem, ShoppingListMeal } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { FoodWithThumbnail } from '@/components/molecules/food/FoodWithThumbnail'
import { useOpen } from '@/utils/useOpen'

import { FOOD_FORM_LABEL_KEYS, SHOPPING_SHORTFALL_KEYS } from './constants'
import { styles } from './ShoppingList.styles'
import { ShoppingItemSheet } from './ShoppingItemSheet'
import { useItemMark } from './useItemMark'
import { useShoppingAmountText } from './useShoppingAmountText'
import { useSlotLabel } from './useSlotLabel'
import { findItemReviewMeals, findShortfall, isMarkSettled } from './utils'

type ShoppingItemRowProps = {
  planId: string
  item: ShoppingListItem
  meals: readonly ShoppingListMeal[]
}

export function ShoppingItemRow({ planId, item, meals }: ShoppingItemRowProps) {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const labelSlot = useSlotLabel()
  const amountText = useShoppingAmountText()
  const [isOpen, { open, close }] = useOpen()
  const { isBusy, pendingState, markAs, putBack } = useItemMark(planId, item)
  const {
    foodKey,
    images,
    name,
    form,
    requiredG,
    optionalG,
    unmeasured,
    mark,
    labelCheckMealIds,
  } = item
  const reviewMeals = findItemReviewMeals(item, meals)
  const title = t('shopping-item-name', {
    name,
    form: t(FOOD_FORM_LABEL_KEYS[form]),
  })
  const amount = amountText(requiredG, optionalG)
  const check =
    reviewMeals.length > 0
      ? t('shopping-item-check', {
          meals: reviewMeals.map(labelSlot).join('; '),
        })
      : null
  const labelReason =
    labelCheckMealIds.length > 0 ? t('shopping-label-reason') : null
  const shortfallMark = findShortfall(item)
  const isTicked = mark !== null && isMarkSettled(mark)
  const shortfall = shortfallMark
    ? t(SHOPPING_SHORTFALL_KEYS[shortfallMark.state], {
        marked: amountText(shortfallMark.requiredG, shortfallMark.optionalG),
        more: amountText(
          shortfallMark.moreRequiredG,
          shortfallMark.moreOptionalG,
        ),
      })
    : null

  return (
    <View style={[styles.item, check ? styles.itemToCheck : null]}>
      <View style={styles.itemRow}>
        <IconButton
          icon={isTicked ? 'checked' : 'unchecked'}
          accessibilityLabel={
            isTicked
              ? t('shopping-unmark-item', { name: title })
              : t('shopping-mark-item', { name: title })
          }
          isLoading={isBusy}
          onPress={() => (isTicked ? putBack() : markAs('COLLECTED'))}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            title,
            amount,
            unmeasured ? t('shopping-unmeasured') : null,
            check,
            labelReason,
            shortfall,
          ]
            .filter(Boolean)
            .join('. ')}
          accessibilityHint={t('shopping-item-details')}
          onPress={open}
          style={styles.itemMain}
        >
          <FoodWithThumbnail images={images}>
            <Text variant="button">{title}</Text>
            {amount ? <Text variant="body">{amount}</Text> : null}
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
            {labelReason ? (
              <Text variant="subtitle" color="warning">
                {labelReason}
              </Text>
            ) : null}
            {shortfall ? (
              <Text variant="subtitle" color="warning">
                {shortfall}
              </Text>
            ) : null}
          </FoodWithThumbnail>
        </Pressable>
      </View>
      {labelReason ? (
        <Button
          title={t('shopping-check-label')}
          accessibilityLabel={t('shopping-check-label-a11y', { name })}
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: '/confirm-product/[foodKey]',
              params: { foodKey },
            })
          }
        />
      ) : null}
      {shortfallMark ? (
        <Button
          title={t('shopping-enough')}
          variant="secondary"
          isLoading={pendingState === shortfallMark.state}
          isDisabled={isBusy}
          onPress={() => markAs(shortfallMark.state)}
        />
      ) : null}
      {isOpen ? (
        <ShoppingItemSheet
          planId={planId}
          item={item}
          meals={meals}
          title={title}
          onClose={close}
        />
      ) : null}
    </View>
  )
}
