import { View } from 'react-native'

import { Chip } from '@/components/atoms/Chip'
import { Text } from '@/components/atoms/Text'

import { styles } from './ChoiceField.styles'

type ChoiceFieldProps<Value extends string> = {
  label?: string
  hint?: string
  options: readonly { value: Value; label: string }[]
  value: Value | null
  onChange: (value: Value) => void
  errorMessage?: string
  isDisabled?: boolean
  labelColor?: 'text' | 'textMuted'
}

export function ChoiceField<Value extends string>({
  label,
  hint,
  options,
  value,
  onChange,
  errorMessage,
  isDisabled = false,
  labelColor = 'textMuted',
}: ChoiceFieldProps<Value>) {
  return (
    <View style={styles.container}>
      {label ? (
        <Text variant="label" color={labelColor} accessibilityRole="header">
          {label}
        </Text>
      ) : null}
      <View style={styles.options}>
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            role="radio"
            isSelected={value === option.value}
            isDisabled={isDisabled}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
      {errorMessage ? (
        <Text variant="link" color="danger" accessibilityLiveRegion="polite">
          {errorMessage}
        </Text>
      ) : null}
      {hint ? (
        <Text variant="subtitle" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  )
}
