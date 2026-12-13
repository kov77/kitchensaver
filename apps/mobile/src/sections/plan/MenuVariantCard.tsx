import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MenuRecipe, MenuVariant } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { formatDisplayDay, parseIsoDate } from '@/utils/dates'

import { VARIANT_EMPHASIS_LABEL_KEYS } from './constants'
import { MenuSlotRow } from './MenuSlotRow'
import { styles } from './MenuVariantCard.styles'
import { getFilledSlots, groupSlotsByDay, hasEmptyMeal } from './utils'

type MenuVariantCardProps = {
  variant: MenuVariant
  recipes: ReadonlyMap<string, MenuRecipe>
  isSelected: boolean
  onPress: () => void
}

export function MenuVariantCard({
  variant,
  recipes,
  isSelected,
  onPress,
}: MenuVariantCardProps) {
  const { t } = useTranslation('plan')
  const { emphasis, slots, warnings } = variant
  const filledCount = getFilledSlots(variant).length
  const emphasisLabel = t(VARIANT_EMPHASIS_LABEL_KEYS[emphasis])
  const summary = t('menu-summary', {
    filled: filledCount,
    total: slots.length,
  })

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={[
        emphasisLabel,
        summary,
        ...getFilledSlots(variant).map(
          ({ candidateId }) => recipes.get(candidateId)?.title,
        ),
      ]
        .filter(Boolean)
        .join('. ')}
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[styles.card, isSelected && styles.selected]}
    >
      <View>
        <Text variant="button">{emphasisLabel}</Text>
        <Text variant="subtitle" color="textMuted">
          {summary}
        </Text>
      </View>
      {warnings.map(({ code, recipeId, slots: repeatedSlots }) => (
        <Text key={`${code}-${recipeId}`} variant="subtitle" color="warning">
          {t('menu-warning-REPEATED_RECIPE', {
            recipe: recipes.get(recipeId)?.title ?? '',
            count: repeatedSlots.length,
          })}
        </Text>
      ))}
      {hasEmptyMeal(variant) ? (
        <Text variant="subtitle" color="warning">
          {t('menu-unfilled-note')}
        </Text>
      ) : null}
      {groupSlotsByDay(variant).map(({ mealDate, slots: daySlots }) => (
        <View key={mealDate} style={styles.day}>
          <Text variant="button" accessibilityRole="header">
            {formatDisplayDay(parseIsoDate(mealDate))}
          </Text>
          {daySlots.map((slot) => (
            <MenuSlotRow
              key={`${slot.mealDate}-${slot.mealType}`}
              slot={slot}
              recipe={
                slot.status === 'FILLED'
                  ? recipes.get(slot.candidateId)
                  : undefined
              }
            />
          ))}
        </View>
      ))}
    </Pressable>
  )
}
