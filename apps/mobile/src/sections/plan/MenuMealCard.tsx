import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MenuRecipe, MenuSlot } from '@/api/types'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { describeDishWarnings } from '@/core/allergens'
import { useOpen } from '@/utils/useOpen'

import { CandidateWarnings } from './CandidateWarnings'
import { MEAL_LABEL_KEYS, UNFILLED_REASON_LABEL_KEYS } from './constants'
import { MealSummary } from './MealSummary'
import { RecipePreviewSheet } from './RecipePreviewSheet'
import { styles } from './MenuMealCard.styles'

type MenuMealCardProps = {
  slot: MenuSlot
  recipe: MenuRecipe | undefined
  onSwap: () => void
}

export function MenuMealCard({ slot, recipe, onSwap }: MenuMealCardProps) {
  const { t } = useTranslation('plan')
  const [isRecipeOpen, { open: openRecipe, close: closeRecipe }] = useOpen()
  const mealLabel = t(MEAL_LABEL_KEYS[slot.mealType])

  if (slot.status === 'UNFILLED' || !recipe) {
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
        details={
          describeDishWarnings(
            portions.map(({ badge }) => badge),
            warnings.length,
          ) === null ? undefined : (
            <CandidateWarnings portions={portions} warnings={warnings} />
          )
        }
        actions={[
          {
            key: 'recipe',
            label: t('recipe-view'),
            icon: 'recipe',
            onPress: openRecipe,
          },
          {
            key: 'swap',
            label: t('swap-action'),
            icon: 'swap',
            onPress: onSwap,
          },
        ]}
        onPress={openRecipe}
      />
      {isRecipeOpen ? (
        <RecipePreviewSheet
          recipeVersionId={recipe.recipeVersionId}
          title={recipe.title}
          portions={portions}
          onClose={closeRecipe}
        />
      ) : null}
    </View>
  )
}
