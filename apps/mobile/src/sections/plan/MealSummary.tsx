import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealType, MenuRecipe } from '@/api/types'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Text } from '@/components/atoms/Text'

import { MEAL_LABEL_KEYS } from './constants'
import { FavoriteButton } from './FavoriteButton'
import { styles } from './MealSummary.styles'

type MealSummaryProps = {
  mealType: MealType
  recipe: MenuRecipe
  servingsNeeded: number
  accessibilityHint: string
  isExpanded?: boolean
  actions: ReactNode
  onPress: () => void
}

export function MealSummary({
  mealType,
  recipe: { recipeId, title, cuisine, totalMinutes, kcalPerServing, images },
  servingsNeeded,
  accessibilityHint,
  isExpanded,
  actions,
  onPress,
}: MealSummaryProps) {
  const { t } = useTranslation('plan')
  const mealLabel = t(MEAL_LABEL_KEYS[mealType])
  const meta = [
    t('candidate-meta', { cuisine, minutes: totalMinutes }),
    kcalPerServing === null
      ? null
      : t('kcal-per-serving', { kcal: Math.round(kcalPerServing) }),
    t('meal-servings', { count: servingsNeeded }),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <View style={styles.summary}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${mealLabel}. ${title}. ${meta}`}
        accessibilityHint={accessibilityHint}
        accessibilityState={
          isExpanded === undefined ? undefined : { expanded: isExpanded }
        }
        onPress={onPress}
        style={styles.pressable}
      >
        <CatalogImage images={images} size="dish" />
        <View style={styles.text}>
          <Text variant="label" color="textMuted">
            {mealLabel}
          </Text>
          <Text variant="button">{title}</Text>
          <Text variant="subtitle" color="textMuted">
            {meta}
          </Text>
        </View>
      </Pressable>
      <View style={styles.actions}>
        <FavoriteButton recipeId={recipeId} title={title} />
        {actions}
      </View>
    </View>
  )
}
