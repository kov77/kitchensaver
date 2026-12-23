import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MenuSlot } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { TextLink } from '@/components/molecules/TextLink'
import { formatDisplayDay, parseIsoDate } from '@/utils/dates'

import { MEAL_LABEL_KEYS } from './constants'
import { styles } from './MealGaps.styles'
import { toSlotKey } from './utils'

type MealGapsProps = {
  gaps: readonly Pick<MenuSlot, 'mealDate' | 'mealType'>[]
  onSelectDay: (mealDate: string) => void
}

export function MealGaps({ gaps, onSelectDay }: MealGapsProps) {
  const { t } = useTranslation('plan')

  if (gaps.length === 0) return null

  return (
    <View style={styles.notice}>
      <Text variant="button" color="warning">
        {t('gaps-title', { count: gaps.length })}
      </Text>
      <View style={styles.links}>
        {gaps.map((gap) => (
          <TextLink
            key={toSlotKey(gap)}
            label={`${formatDisplayDay(parseIsoDate(gap.mealDate))} · ${t(MEAL_LABEL_KEYS[gap.mealType])}`}
            color="warning"
            onPress={() => onSelectDay(gap.mealDate)}
          />
        ))}
      </View>
    </View>
  )
}
