import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ShoppingListItem, ShoppingListMeal } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { FormMessage } from '@/components/molecules/FormMessage'
import { getErrorMessage } from '@/utils/errors'

import { SHOPPING_MARK_ACTION_KEYS, SHOPPING_MARK_STATES } from './constants'
import { styles } from './ShoppingList.styles'
import { useItemMark } from './useItemMark'
import { useShoppingAmountText } from './useShoppingAmountText'
import { useSlotLabel } from './useSlotLabel'

type ShoppingItemSheetProps = {
  planId: string
  item: ShoppingListItem
  meals: readonly ShoppingListMeal[]
  title: string
  onClose: () => void
}

export function ShoppingItemSheet({
  planId,
  item,
  meals,
  title,
  onClose,
}: ShoppingItemSheetProps) {
  const { t } = useTranslation('plan')
  const labelSlot = useSlotLabel()
  const amountText = useShoppingAmountText()
  const { isBusy, error, pendingState, isPuttingBack, markAs, putBack } =
    useItemMark(planId, item)
  const { requiredG, optionalG, unmeasured, contributions, mark } = item
  const mealsById = new Map(meals.map((meal) => [meal.mealId, meal]))
  const amount = amountText(requiredG, optionalG)

  return (
    <BottomSheet
      title={title}
      closeLabel={t('swap-close')}
      isBusy={isBusy}
      onClose={onClose}
      footer={
        <>
          {error ? <FormMessage message={getErrorMessage(error)} /> : null}
          {SHOPPING_MARK_STATES.filter((state) => state !== mark?.state).map(
            (state) => (
              <Button
                key={state}
                title={t(SHOPPING_MARK_ACTION_KEYS[state])}
                variant={state === 'COLLECTED' ? 'primary' : 'secondary'}
                isLoading={pendingState === state}
                isDisabled={isBusy}
                onPress={() => markAs(state, onClose)}
              />
            ),
          )}
          {mark ? (
            <Button
              title={t('shopping-put-back')}
              variant="secondary"
              isLoading={isPuttingBack}
              isDisabled={isBusy}
              onPress={() => putBack(onClose)}
            />
          ) : null}
        </>
      }
    >
      {amount ? <Text variant="body">{amount}</Text> : null}
      {unmeasured ? (
        <Text variant="subtitle" color="textMuted">
          {t('shopping-unmeasured')}
        </Text>
      ) : null}
      <View style={styles.sources}>
        <Text variant="label" color="textMuted" accessibilityRole="header">
          {t('shopping-sources-title')}
        </Text>
        {contributions.flatMap((contribution) => {
          const meal = mealsById.get(contribution.mealId)
          if (!meal) return []
          return [
            <View key={contribution.mealId} style={styles.source}>
              <Text variant="body">
                {t('shopping-source', {
                  slot: labelSlot(meal),
                  title: meal.title,
                })}
              </Text>
              <Text variant="subtitle" color="textMuted">
                {contribution.unmeasured
                  ? t('shopping-unmeasured')
                  : amountText(contribution.requiredG, contribution.optionalG)}
              </Text>
            </View>,
          ]
        })}
      </View>
    </BottomSheet>
  )
}
