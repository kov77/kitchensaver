import { View } from 'react-native'

import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'

import { TITLE_MAX_LINES } from './constants'
import { styles } from './ScreenHeader.styles'

type ScreenHeaderProps = {
  title?: string
  subtitle?: string
  back?: {
    label: string
    onPress: () => void
    isDisabled?: boolean
  }
}

export function ScreenHeader({ title, subtitle, back }: ScreenHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        {back ? (
          <IconButton
            icon="previous"
            accessibilityLabel={back.label}
            isDisabled={back.isDisabled}
            onPress={back.onPress}
          />
        ) : null}
        {title ? (
          <Text
            variant="title"
            accessibilityRole="header"
            numberOfLines={TITLE_MAX_LINES}
            style={styles.title}
          >
            {title}
          </Text>
        ) : null}
      </View>
      {subtitle ? (
        <Text variant="subtitle" color="textMuted">
          {subtitle}
        </Text>
      ) : null}
    </View>
  )
}
