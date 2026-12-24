import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { PlanMealPortion } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { SectionCard } from '@/components/molecules/SectionCard'

import { styles } from './DayCalories.styles'
import type { CalorieParticipant } from './types'
import { summarizeDayCalories } from './utils'

type DayCaloriesProps = {
  participants: readonly CalorieParticipant[]
  portions: readonly Pick<
    PlanMealPortion,
    'personId' | 'kcal' | 'targetKcal' | 'bound'
  >[]
}

export function DayCalories({ participants, portions }: DayCaloriesProps) {
  const { t } = useTranslation('plan')
  const people = summarizeDayCalories(participants, portions)

  if (people.length === 0) return null

  return (
    <SectionCard title={t('day-calories-title')}>
      {people.map(
        ({
          personId,
          name,
          dailyKcal,
          plannedKcal,
          plannedPercent,
          portionsKcal,
          hasBoundedPortion,
        }) => (
          <View key={personId} style={styles.person}>
            <Text variant="button">{name}</Text>
            <Text variant="body">
              {t('day-calories-goal', {
                kcal: dailyKcal.toLocaleString('en-US'),
              })}
            </Text>
            <Text variant="body">
              {t('day-calories-planned', {
                kcal: plannedKcal.toLocaleString('en-US'),
                percent: plannedPercent,
              })}
            </Text>
            <Text variant="body">
              {t('day-calories-portions', {
                kcal: portionsKcal.toLocaleString('en-US'),
              })}
            </Text>
            {hasBoundedPortion ? (
              <Text variant="subtitle" color="textMuted">
                {t('day-calories-bound')}
              </Text>
            ) : null}
          </View>
        ),
      )}
      <Text variant="subtitle" color="textMuted">
        {t('day-calories-note')}
      </Text>
    </SectionCard>
  )
}
