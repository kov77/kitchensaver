import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealIngredient } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { FoodWithThumbnail } from '@/components/molecules/food/FoodWithThumbnail'

import { styles } from './Card.styles'

type IngredientListProps = {
  ingredients: readonly MealIngredient[]
  servings: number
}

export function IngredientList({ ingredients, servings }: IngredientListProps) {
  const { t } = useTranslation('cook')

  return (
    <View style={styles.card}>
      <Text variant="button" accessibilityRole="header">
        {t('ingredients-title')}
      </Text>
      <Text variant="subtitle" color="textMuted">
        {t('ingredients-subtitle', { count: servings })}
      </Text>
      {ingredients.map(
        ({
          localId,
          foodKey,
          foodRevision,
          form,
          name,
          required,
          totalGrams,
          displayAmount,
          displayUnit,
          safety,
        }) => {
          const amount =
            displayAmount !== null && displayUnit !== null
              ? t('ingredient-amount', {
                  amount: displayAmount,
                  unit: displayUnit,
                  grams: totalGrams,
                })
              : t('ingredient-grams', { grams: totalGrams })
          return (
            <FoodWithThumbnail
              key={localId}
              foodKey={foodKey}
              form={form}
              revision={foodRevision}
            >
              <Text variant="body">
                {name}: {amount}
                {required ? '' : ` (${t('ingredient-optional')})`}
              </Text>
              {safety ? (
                <Text variant="subtitle" color="warning">
                  {t('step-temperature', {
                    name,
                    temp: safety.minInternalTempF,
                  })}
                </Text>
              ) : null}
            </FoodWithThumbnail>
          )
        },
      )}
    </View>
  )
}
