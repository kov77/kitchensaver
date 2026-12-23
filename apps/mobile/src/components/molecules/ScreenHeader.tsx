import type { ReactNode } from 'react'
import { View } from 'react-native'

import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'

import { TITLE_MAX_LINES } from './constants'
import { ScreenInfo } from './ScreenInfo'
import { styles } from './ScreenHeader.styles'

type ScreenHeaderProps = {
  title?: string
  info?: string
  back?: {
    label: string
    onPress: () => void
    isDisabled?: boolean
  }
  actions?: ReactNode
}

export function ScreenHeader({
  title,
  info,
  back,
  actions,
}: ScreenHeaderProps) {
  return (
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
      ) : (
        <View style={styles.title} />
      )}
      {info && title ? <ScreenInfo title={title} text={info} /> : null}
      {actions}
    </View>
  )
}
