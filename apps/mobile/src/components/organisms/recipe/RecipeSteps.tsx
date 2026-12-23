import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { SectionCard } from '@/components/molecules/SectionCard'
import type { RecipeIngredient, RecipeStep } from '@/core/types'

import { styles } from './RecipeSteps.styles'

type RecipeStepsProps = {
  steps: readonly RecipeStep[]
  ingredients: readonly RecipeIngredient[]
}

export function RecipeSteps({ steps, ingredients }: RecipeStepsProps) {
  const { t } = useTranslation('cook')

  return (
    <SectionCard title={t('steps-title')}>
      {steps.map(({ n, text, durationMinutes, attended, ingredientIds }) => {
        const temperatures = ingredients.filter(
          ({ localId, safety }) => safety && ingredientIds.includes(localId),
        )
        return (
          <View key={n} style={styles.step}>
            <Text variant="body">
              {n}. {text}
            </Text>
            <Text variant="subtitle" color="textMuted">
              {t('step-minutes', { minutes: durationMinutes })} ·{' '}
              {attended ? t('step-attended') : t('step-unattended')}
            </Text>
            {temperatures.map(({ localId, name, safety }) => (
              <Text key={localId} variant="subtitle" color="warning">
                {t('step-temperature', {
                  name,
                  temp: safety?.minInternalTempF,
                })}
              </Text>
            ))}
          </View>
        )
      })}
    </SectionCard>
  )
}
