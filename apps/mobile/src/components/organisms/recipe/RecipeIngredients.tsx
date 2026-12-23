import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { FoodWithThumbnail } from '@/components/molecules/food/FoodWithThumbnail'
import { SectionCard } from '@/components/molecules/SectionCard'
import type { RecipeIngredient } from '@/core/types'

type RecipeIngredientsProps = {
  ingredients: readonly RecipeIngredient[]
}

export function RecipeIngredients({ ingredients }: RecipeIngredientsProps) {
  const { t } = useTranslation('cook')

  return (
    <SectionCard title={t('ingredients-title')}>
      {ingredients.map(
        ({
          localId,
          images,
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
            <FoodWithThumbnail key={localId} images={images}>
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
    </SectionCard>
  )
}
