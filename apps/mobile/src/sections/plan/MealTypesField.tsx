import {
  useController,
  type Control,
  type FieldPathByValue,
} from 'react-hook-form'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealType } from '@/api/types'
import { Chip } from '@/components/atoms/Chip'
import { Text } from '@/components/atoms/Text'

import { MEAL_LABEL_KEYS, MEAL_TYPES } from './constants'
import { styles } from './PlanSteps.styles'
import type { WhenValues } from './schemas'

type MealTypesFieldProps = {
  control: Control<WhenValues>
  name: FieldPathByValue<WhenValues, MealType[]>
}

export function MealTypesField({ control, name }: MealTypesFieldProps) {
  const { t } = useTranslation('plan')
  const {
    field: { value, onChange },
    fieldState: { error },
  } = useController({ control, name })

  const toggle = (mealType: MealType) =>
    onChange(
      value.includes(mealType)
        ? value.filter((selected) => selected !== mealType)
        : MEAL_TYPES.filter(
            (candidate) => candidate === mealType || value.includes(candidate),
          ),
    )

  return (
    <View style={styles.group}>
      <Text variant="label" color="textMuted" accessibilityRole="header">
        {t('meals-label')}
      </Text>
      <View style={styles.options}>
        {MEAL_TYPES.map((mealType) => (
          <Chip
            key={mealType}
            label={t(MEAL_LABEL_KEYS[mealType])}
            isSelected={value.includes(mealType)}
            onPress={() => toggle(mealType)}
          />
        ))}
      </View>
      {error ? (
        <Text variant="link" color="danger" accessibilityLiveRegion="polite">
          {error.message}
        </Text>
      ) : null}
    </View>
  )
}
