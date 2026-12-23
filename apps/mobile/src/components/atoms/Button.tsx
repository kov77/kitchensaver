import { ActivityIndicator, Pressable, Text } from 'react-native'

import { colors } from '@/theme/colors'

import type { ICON_NAMES } from './constants'
import { Icon } from './Icon'
import { styles } from './Button.styles'

type ButtonVariant = 'primary' | 'secondary' | 'danger'

type ButtonProps = {
  title: string
  accessibilityLabel?: string
  onPress: () => void
  variant?: ButtonVariant
  size?: 'regular' | 'compact'
  icon?: keyof typeof ICON_NAMES
  isLoading?: boolean
  isDisabled?: boolean
}

const VARIANT_STYLES = {
  primary: {
    button: styles.primary,
    title: styles.primaryTitle,
    spinner: colors.textOnBrand,
    iconColor: 'textOnBrand',
  },
  secondary: {
    button: styles.secondary,
    title: styles.secondaryTitle,
    spinner: colors.brandPrimary,
    iconColor: 'brandPrimary',
  },
  danger: {
    button: styles.danger,
    title: styles.dangerTitle,
    spinner: colors.textOnBrand,
    iconColor: 'textOnBrand',
  },
} as const

export function Button({
  title,
  accessibilityLabel = title,
  onPress,
  variant = 'primary',
  size = 'regular',
  icon,
  isLoading = false,
  isDisabled = false,
}: ButtonProps) {
  const variantStyles = VARIANT_STYLES[variant]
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
        styles[size],
        variantStyles.button,
        (pressed || isInactive) && styles.inactive,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator color={variantStyles.spinner} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={variantStyles.iconColor} /> : null}
          <Text style={[styles.title, variantStyles.title]}>{title}</Text>
        </>
      )}
    </Pressable>
  )
}
