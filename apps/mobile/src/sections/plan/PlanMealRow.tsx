import { Pressable } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { PlanMeal } from '@/api/types'
import { Text } from '@/components/atoms/Text'

import { MEAL_LABEL_KEYS } from './constants'
import { styles } from './PlanMealRow.styles'

type PlanMealRowProps = {
  meal: PlanMeal
  onPress: () => void
}

export function PlanMealRow({
  meal: { mealType, recipe, servingsNeeded },
  onPress,
}: PlanMealRowProps) {
  const { t } = useTranslation('plan')
  const mealLabel = t(MEAL_LABEL_KEYS[mealType])
  const meta = t('meal-meta', {
    cuisine: recipe.cuisine,
    minutes: recipe.totalMinutes,
  })
  const servings = t('meal-servings', { count: servingsNeeded })

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${mealLabel}. ${recipe.title}. ${meta}. ${servings}`}
      accessibilityHint={t('meal-hint')}
      onPress={onPress}
      style={styles.row}
    >
      <Text variant="label" color="textMuted">
        {mealLabel}
      </Text>
      <Text variant="button">{recipe.title}</Text>
      <Text variant="subtitle" color="textMuted">
        {`${meta} · ${servings}`}
      </Text>
    </Pressable>
  )
}
