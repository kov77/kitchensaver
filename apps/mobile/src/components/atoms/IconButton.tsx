import Ionicons from '@expo/vector-icons/Ionicons'
import { ActivityIndicator, Pressable } from 'react-native'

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
  isLoading?: boolean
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
  isLoading = false,
  isDisabled = false,
}: IconButtonProps) {
  const isInactive = isLoading || isDisabled

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isInactive, busy: isLoading }}
      disabled={isInactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        (pressed || isDisabled) && styles.inactive,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator color={ICON_COLORS[variant]} />
      ) : (
        <Ionicons
          name={ICON_NAMES[icon]}
          size={sizes.icon}
          color={ICON_COLORS[variant]}
        />
      )}
    </Pressable>
  )
}
