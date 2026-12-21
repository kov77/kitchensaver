import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable } from 'react-native'

import { colors } from '@/theme/colors'
import { sizes } from '@/theme/sizes'

import { ICON_NAMES } from './constants'
import { styles } from './IconButton.styles'

type IconButtonVariant = 'neutral' | 'danger'

type IconButtonProps = {
  icon: keyof typeof ICON_NAMES
  accessibilityLabel: string
  onPress: () => void
  variant?: IconButtonVariant
  isDisabled?: boolean
}

const ICON_COLORS = {
  neutral: colors.brandPrimary,
  danger: colors.danger,
} as const

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'neutral',
  isDisabled = false,
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        (pressed || isDisabled) && styles.inactive,
      ]}
    >
      <Ionicons
        name={ICON_NAMES[icon]}
        size={sizes.icon}
        color={ICON_COLORS[variant]}
      />
    </Pressable>
  )
}
