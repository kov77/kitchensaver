import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { PlanMealDetail } from '@/api/types'
import { Illustration } from '@/components/atoms/Illustration'
import { Text } from '@/components/atoms/Text'
import { SectionCard } from '@/components/molecules/SectionCard'

import { styles } from './NutritionNote.styles'
import { toNutritionLine } from './utils'

type NutritionNoteProps = {
  nutrition: PlanMealDetail['nutrition']
}

export function NutritionNote({ nutrition }: NutritionNoteProps) {
  const { t } = useTranslation('cook')
  const { perServing, provenance } = nutrition
  const line = toNutritionLine(perServing)
  const hasEstimates = provenance.estimatedIngredientIds.length > 0

  return (
    <SectionCard title={t('nutrition-title')}>
      <View style={styles.summary}>
        <Illustration name="nutrition" />
        {line ? (
          <Text variant="body" style={styles.line}>
            {t('nutrition-line', line)}
          </Text>
        ) : null}
      </View>
      <Text variant="subtitle" color="textMuted">
        {provenance.method === 'RECIPE_COMPUTED'
          ? t('nutrition-calculated')
          : t('nutrition-unavailable')}
      </Text>
      {hasEstimates ? (
        <Text variant="subtitle" color="warning">
          {t('nutrition-estimates')}
        </Text>
      ) : null}
    </SectionCard>
  )
}
