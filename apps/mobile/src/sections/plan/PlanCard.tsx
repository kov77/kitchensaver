import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { PlanSummary } from '@/api/types'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { formatPlanPeriod } from '@/utils/dates'

import { PLAN_STATUS_LABEL_KEYS } from './constants'
import { styles } from './PlanCard.styles'

type PlanCardProps = {
  plan: PlanSummary
  isBusy: boolean
  onPress: () => void
  onDelete: () => void
}

export function PlanCard({
  plan: { label, status, periodStart, days, mealCount, participantCount },
  isBusy,
  onPress,
  onDelete,
}: PlanCardProps) {
  const { t } = useTranslation('plan')
  const period = formatPlanPeriod(periodStart, days)
  const title = label ?? period
  const details = [
    t(PLAN_STATUS_LABEL_KEYS[status]),
    t('card-meals', { count: mealCount }),
    t('card-people', { count: participantCount }),
  ].join(' · ')

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, label ? period : null, details]
          .filter(Boolean)
          .join('. ')}
        accessibilityHint={t('card-hint')}
        onPress={onPress}
        style={styles.main}
      >
        <Text variant="button">{title}</Text>
        {label ? (
          <Text variant="subtitle" color="textMuted">
            {period}
          </Text>
        ) : null}
        <Text variant="subtitle" color="textMuted">
          {details}
        </Text>
      </Pressable>
      <IconButton
        icon="delete"
        variant="danger"
        accessibilityLabel={t('delete-label', { title })}
        isDisabled={isBusy}
        onPress={onDelete}
      />
    </View>
  )
}
