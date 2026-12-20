import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MenuRecipe, MenuSlot } from '@/api/types'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { AllergenLines } from '@/components/organisms/AllergenLines'
import { useOpen } from '@/utils/useOpen'

import {
  CANDIDATE_WARNING_KEYS,
  MEAL_LABEL_KEYS,
  UNFILLED_REASON_LABEL_KEYS,
} from './constants'
import { MealSummary } from './MealSummary'
import { styles } from './MenuMealCard.styles'

type MenuMealCardProps = {
  slot: MenuSlot
  recipe: MenuRecipe | undefined
  onSwap: () => void
}

export function MenuMealCard({ slot, recipe, onSwap }: MenuMealCardProps) {
  const { t } = useTranslation('plan')
  const [isOpen, { toggle }] = useOpen()

  if (slot.status === 'UNFILLED' || !recipe) {
    const mealLabel = t(MEAL_LABEL_KEYS[slot.mealType])
    return (
      <View style={[styles.card, styles.unfilled]}>
        <View style={styles.unfilledText}>
          <Text variant="label" color="textMuted">
            {mealLabel}
          </Text>
          <Text variant="body" color="textMuted">
            {slot.status === 'UNFILLED'
              ? t(UNFILLED_REASON_LABEL_KEYS[slot.reason])
              : t('menu-recipe-missing')}
          </Text>
        </View>
        <IconButton
          icon="swap"
          accessibilityLabel={t('swap-title', { meal: mealLabel })}
          onPress={onSwap}
        />
      </View>
    )
  }

  const { mealType, servingsNeeded, portions, warnings } = slot

  return (
    <View style={styles.card}>
      <MealSummary
        mealType={mealType}
        recipe={recipe}
        servingsNeeded={servingsNeeded}
        accessibilityHint={t('menu-meal-hint')}
        isExpanded={isOpen}
        onPress={toggle}
        onSwap={onSwap}
      />
      <AllergenLines badges={portions.map(({ badge }) => badge)} />
      {warnings.map(({ code, personId }) => (
        <Text
          key={`${code}-${personId ?? ''}`}
          variant="subtitle"
          color="warning"
        >
          {t(CANDIDATE_WARNING_KEYS[code], {
            name: portions.find((portion) => portion.personId === personId)
              ?.name,
          })}
        </Text>
      ))}
      {isOpen ? (
        <View style={styles.details}>
          {portions.map(({ personId, name, factor, kcal }) => (
            <Text key={personId} variant="subtitle">
              {t('menu-portion', { name, factor, kcal: Math.round(kcal) })}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  )
}
