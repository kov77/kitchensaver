import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealType } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'

import { MEAL_LABEL_KEYS } from './constants'
import { styles } from './EmptyMealCard.styles'

type EmptyMealCardProps = {
  mealType: MealType
  isDisabled: boolean
  onFind: () => void
}

export function EmptyMealCard({
  mealType,
  isDisabled,
  onFind,
}: EmptyMealCardProps) {
  const { t } = useTranslation('plan')
  const mealLabel = t(MEAL_LABEL_KEYS[mealType])

  return (
    <View style={styles.card}>
      <View style={styles.text}>
        <Text variant="label" color="textMuted">
          {mealLabel}
        </Text>
        <Text variant="body" color="textMuted">
          {t('gap-empty')}
        </Text>
      </View>
      <Button
        title={t('gap-find')}
        accessibilityLabel={t('gap-find-label', { meal: mealLabel })}
        variant="secondary"
        size="compact"
        icon="swap"
        isDisabled={isDisabled}
        onPress={onFind}
      />
    </View>
  )
}
