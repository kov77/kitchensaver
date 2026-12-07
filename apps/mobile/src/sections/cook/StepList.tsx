import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealIngredient, MealStep } from '@/api/types'
import { Text } from '@/components/atoms/Text'

import { styles } from './Card.styles'

type StepListProps = {
  steps: readonly MealStep[]
  ingredients: readonly MealIngredient[]
}

export function StepList({ steps, ingredients }: StepListProps) {
  const { t } = useTranslation('cook')

  return (
    <View style={styles.card}>
      <Text variant="button" accessibilityRole="header">
        {t('steps-title')}
      </Text>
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
    </View>
  )
}
