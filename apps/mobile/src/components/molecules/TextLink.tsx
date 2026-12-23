import { Pressable } from 'react-native'

import { Text } from '@/components/atoms/Text'
import { sizes } from '@/theme/sizes'

import { styles } from './TextLink.styles'

type TextLinkProps = {
  label: string
  accessibilityLabel?: string
  color?: 'brandPrimary' | 'warning'
  onPress: () => void
}

export function TextLink({
  label,
  accessibilityLabel = label,
  color = 'brandPrimary',
  onPress,
}: TextLinkProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={sizes.linkHitSlop}
      onPress={onPress}
      style={styles.link}
    >
      <Text variant="link" color={color} style={styles.text}>
        {label}
      </Text>
    </Pressable>
  )
}
