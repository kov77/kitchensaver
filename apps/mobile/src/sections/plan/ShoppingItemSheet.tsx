import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type {
  ShoppingListItem,
  ShoppingListMeal,
  ShoppingMarkState,
} from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { FormMessage } from '@/components/molecules/FormMessage'
import { getErrorMessage } from '@/utils/errors'
import { useOpen } from '@/utils/useOpen'

import { SHOPPING_MARK_ACTION_KEYS, SHOPPING_MARK_STATES } from './constants'
import { HaveAmountSheet } from './HaveAmountSheet'
import { styles } from './ShoppingList.styles'
import { useItemMark } from './useItemMark'
import { useShoppingAmountText } from './useShoppingAmountText'
import { useSlotLabel } from './useSlotLabel'
import { formatHaveGrams } from './utils'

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
  const {
    isBusy,
    error,
    pendingState,
    isPuttingBack,
    markAs,
    markHave,
    putBack,
  } = useItemMark(planId, item)
  const [isEnteringHave, { open: enterHave, close: leaveHave }] = useOpen()
  const { requiredG, optionalG, unmeasured, contributions, mark } = item
  const mealsById = new Map(meals.map((meal) => [meal.mealId, meal]))
  const amount = amountText(requiredG, optionalG)
  const asksHowMuch = !unmeasured && requiredG + optionalG > 0

  const choose = (state: ShoppingMarkState) => {
    if (state === 'ALREADY_HAVE' && asksHowMuch) {
      enterHave()
      return
    }
    markAs(state, onClose)
  }

  if (isEnteringHave) {
    return (
      <HaveAmountSheet
        title={title}
        neededText={amount}
        initialGrams={formatHaveGrams(item)}
        isSaving={isBusy}
        errorMessage={error ? getErrorMessage(error) : null}
        onSave={(haveG) => markHave(haveG, onClose)}
        onBack={leaveHave}
      />
    )
  }

  return (
    <BottomSheet
      title={title}
      closeLabel={t('swap-close')}
      isBusy={isBusy}
      onClose={onClose}
      footer={
        <>
          {error ? <FormMessage message={getErrorMessage(error)} /> : null}
          {SHOPPING_MARK_STATES.filter(
            (state) =>
              state !== mark?.state ||
              (state === 'ALREADY_HAVE' && asksHowMuch),
          ).map((state) => (
            <Button
              key={state}
              title={t(SHOPPING_MARK_ACTION_KEYS[state])}
              variant={state === 'COLLECTED' ? 'primary' : 'secondary'}
              isLoading={pendingState === state}
              isDisabled={isBusy}
              onPress={() => choose(state)}
            />
          ))}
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
      <CatalogImage images={item.images} size="hero" />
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
