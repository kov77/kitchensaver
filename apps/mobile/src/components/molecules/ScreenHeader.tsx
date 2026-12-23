import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'

import { Icon } from '@/components/atoms/Icon'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'

import { ActionMenu } from './ActionMenu'
import { TITLE_MAX_LINES } from './constants'
import { ScreenInfo } from './ScreenInfo'
import { styles } from './ScreenHeader.styles'
import type { ActionMenuItem } from './types'

type ScreenHeaderProps = {
  title?: string
  titleMenu?: { accessibilityLabel: string; items: readonly ActionMenuItem[] }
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
  titleMenu,
  info,
  back,
  actions,
}: ScreenHeaderProps) {
  const renderTitle = () => {
    if (!title) return <View style={styles.title} />
    if (!titleMenu) {
      return (
        <Text
          variant="title"
          accessibilityRole="header"
          numberOfLines={TITLE_MAX_LINES}
          style={styles.title}
        >
          {title}
        </Text>
      )
    }
    return (
      <View style={styles.title}>
        <ActionMenu
          accessibilityLabel={titleMenu.accessibilityLabel}
          items={titleMenu.items}
          renderTrigger={(open) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${title}. ${titleMenu.accessibilityLabel}`}
              onPress={open}
              style={styles.titleButton}
            >
              <Text
                variant="title"
                numberOfLines={TITLE_MAX_LINES}
                style={styles.titleText}
              >
                {title}
              </Text>
              <Icon name="expand" />
            </Pressable>
          )}
        />
      </View>
    )
  }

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
      {renderTitle()}
      {info && title ? <ScreenInfo title={title} text={info} /> : null}
      {actions}
    </View>
  )
}
