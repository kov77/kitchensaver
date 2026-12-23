import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MenuRecipe, MenuSlot } from '@/api/types'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { TextLink } from '@/components/molecules/TextLink'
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
  const [isOpen, { toggle }] = useOpen()
  const [isRecipeOpen, { open: openRecipe, close: closeRecipe }] = useOpen()

  const mealLabel = t(MEAL_LABEL_KEYS[slot.mealType])
  const swapButton = (
    <IconButton
      icon="swap"
      accessibilityLabel={t('swap-title', { meal: mealLabel })}
      onPress={onSwap}
    />
  )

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
        {swapButton}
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
        actions={swapButton}
        onPress={toggle}
      />
      <TextLink
        label={t('recipe-open')}
        accessibilityLabel={t('recipe-open-label', { title: recipe.title })}
        onPress={openRecipe}
      />
      <CandidateWarnings portions={portions} warnings={warnings} />
      {isOpen ? (
        <View style={styles.details}>
          {portions.map(({ personId, name, factor, kcal }) => (
            <Text key={personId} variant="subtitle">
              {t('menu-portion', { name, factor, kcal: Math.round(kcal) })}
            </Text>
          ))}
        </View>
      ) : null}
      {isRecipeOpen ? (
        <RecipePreviewSheet
          recipeVersionId={recipe.recipeVersionId}
          title={recipe.title}
          onClose={closeRecipe}
        />
      ) : null}
    </View>
  )
}
