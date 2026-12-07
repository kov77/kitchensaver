import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealPortion } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { AllergenLines } from '@/components/organisms/AllergenLines'

import { styles } from './Card.styles'

type PortionCardProps = {
  portion: MealPortion
}

export function PortionCard({ portion }: PortionCardProps) {
  const { t } = useTranslation('cook')
  const { name, factor, kcal, targetKcal, proteinG, fatG, carbsG, check } =
    portion

  return (
    <View style={styles.card}>
      <Text variant="button">{name}</Text>
      <Text variant="body">
        {t('portion-line', { factor, kcal, target: targetKcal })}
      </Text>
      {proteinG !== null && fatG !== null && carbsG !== null ? (
        <Text variant="subtitle" color="textMuted">
          {t('portion-macros', {
            protein: proteinG,
            fat: fatG,
            carbs: carbsG,
          })}
        </Text>
      ) : null}
      {check.badge ? (
        <AllergenLines badges={[check.badge]} />
      ) : (
        <Text variant="subtitle" color="warning">
          {t('portion-not-checked')}
        </Text>
      )}
    </View>
  )
}
