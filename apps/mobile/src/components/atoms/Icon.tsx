import Ionicons from '@expo/vector-icons/Ionicons'

import { colors } from '@/theme/colors'
import { sizes } from '@/theme/sizes'

import { ICON_NAMES } from './constants'

type IconProps = {
  name: keyof typeof ICON_NAMES
  color?: keyof typeof colors
  size?: number
}

export function Icon({
  name,
  color = 'brandPrimary',
  size = sizes.icon,
}: IconProps) {
  return (
    <Ionicons
      name={ICON_NAMES[name]}
      size={size}
      color={colors[color]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  )
}
