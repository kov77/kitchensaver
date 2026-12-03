import { useController, type Control } from 'react-hook-form'
import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { PersonListItem } from '@/api/types'
import { Avatar } from '@/components/atoms/Avatar'
import { Text } from '@/components/atoms/Text'
import { FormTextField } from '@/components/molecules/FormTextField'
import { usePersonSummary } from '@/core/usePersonSummary'

import { styles } from './ParticipantCard.styles'
import type { PeopleValues } from './schemas'

type ParticipantCardProps = {
  control: Control<PeopleValues>
  index: number
  person: PersonListItem
}

export function ParticipantCard({
  control,
  index,
  person: { name, age, goal, planReadiness },
}: ParticipantCardProps) {
  const { t } = useTranslation('plan')
  const { describeGoal, describeReadiness } = usePersonSummary()
  const {
    field: { value: isSelected, onChange },
  } = useController({ control, name: `people.${index}.isSelected` })
  const readinessHint = describeReadiness(planReadiness)
  const isDisabled = !planReadiness.ready

  return (
    <View
      style={[
        styles.container,
        isSelected && styles.selected,
        isDisabled && styles.disabled,
      ]}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={[
          `${name}, ${age}.`,
          describeGoal(goal),
          readinessHint,
        ]
          .filter(Boolean)
          .join(' ')}
        accessibilityState={{ checked: isSelected, disabled: isDisabled }}
        disabled={isDisabled}
        onPress={() => onChange(!isSelected)}
        style={styles.row}
      >
        <Avatar initial={name.slice(0, 1).toUpperCase()} />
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
      {isSelected && goal ? (
        <View>
          <FormTextField
            control={control}
            name={`people.${index}.kcal`}
            label={t('kcal-label')}
            keyboardType="number-pad"
            placeholder={t('kcal-placeholder', {
              kcal: goal.dailyKcal.toLocaleString('en-US'),
            })}
          />
          <Text variant="subtitle" color="textMuted">
            {t('kcal-hint')}
          </Text>
        </View>
      ) : null}
    </View>
  )
}
