import { Pressable } from 'react-native'

import { Text } from './Text'
import { styles } from './Chip.styles'

type ChipProps = {
  label: string
  accessibilityLabel?: string
  isSelected: boolean
  isDisabled?: boolean
  onPress: () => void
  role?: 'checkbox' | 'radio'
}

export function Chip({
  label,
  accessibilityLabel = label,
  isSelected,
  isDisabled = false,
  onPress,
  role = 'checkbox',
}: ChipProps) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: isSelected, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={[
        styles.chip,
        isSelected && styles.selected,
        isDisabled && styles.inactive,
      ]}
    >
      <Text variant="input" color={isSelected ? 'brandPrimary' : 'text'}>
        {label}
      </Text>
    </Pressable>
  )
}
