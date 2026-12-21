import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { PersonListItem } from '@/api/types'
import { Avatar } from '@/components/atoms/Avatar'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { usePersonSummary } from '@/core/usePersonSummary'

import { styles } from './PersonCard.styles'
import { getInitial } from './utils'

type PersonCardProps = {
  person: PersonListItem
  isBusy: boolean
  onPress: () => void
  onDelete: () => void
}

export function PersonCard({
  person: { name, age, goal, planReadiness },
  isBusy,
  onPress,
  onDelete,
}: PersonCardProps) {
  const { t } = useTranslation('people')
  const { describeGoal, describeReadiness } = usePersonSummary()
  const readinessHint = describeReadiness(planReadiness)

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          `${name}, ${age}.`,
          describeGoal(goal),
          readinessHint,
        ]
          .filter(Boolean)
          .join(' ')}
        accessibilityHint={t('card-hint')}
        onPress={onPress}
        style={styles.main}
      >
        <Avatar initial={getInitial(name)} />
        <View style={styles.details}>
          <Text variant="button">{`${name} · ${age}`}</Text>
          <Text variant="subtitle" color="textMuted">
            {describeGoal(goal)}
          </Text>
          {readinessHint ? (
            <Text variant="link" color="warning">
              {readinessHint}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <IconButton
        icon="edit"
        accessibilityLabel={t('edit-label', { name })}
        onPress={onPress}
      />
      <IconButton
        icon="remove"
        variant="danger"
        accessibilityLabel={t('delete-label', { name })}
        isDisabled={isBusy}
        onPress={onDelete}
      />
    </View>
  )
}
