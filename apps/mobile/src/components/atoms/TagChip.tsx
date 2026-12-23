import { Pressable, View } from 'react-native'

import { REMOVE_SYMBOL } from './constants'
import { Text } from './Text'
import { styles } from './TagChip.styles'

type TagChipProps = {
  label: string
  removeLabel: string
  onRemove: () => void
  variant?: 'neutral' | 'danger'
  isDisabled?: boolean
}

export function TagChip({
  label,
  removeLabel,
  onRemove,
  variant = 'neutral',
  isDisabled = false,
}: TagChipProps) {
  return (
    <View style={[styles.chip, styles[variant]]}>
      <Text variant="input" color={variant === 'danger' ? 'danger' : 'text'}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        accessibilityState={{ disabled: isDisabled }}
        disabled={isDisabled}
        onPress={onRemove}
        style={({ pressed }) => [
          styles.remove,
          (pressed || isDisabled) && styles.inactive,
        ]}
      >
        <Text variant="button" color="danger">
          {REMOVE_SYMBOL}
        </Text>
      </Pressable>
    </View>
  )
}
