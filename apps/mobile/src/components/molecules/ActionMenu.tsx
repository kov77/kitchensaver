import { useRef, useState, type ReactNode } from 'react'
import {
  Modal,
  Pressable,
  View,
  useWindowDimensions,
  type ViewInstance,
} from 'react-native'

import { Icon } from '@/components/atoms/Icon'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { spacing } from '@/theme/spacing'
import { placeMenuAt } from '@/utils/layout'
import { useOpen } from '@/utils/useOpen'

import { styles } from './ActionMenu.styles'
import type { ActionMenuItem } from './types'

type ActionMenuProps = {
  accessibilityLabel: string
  items: readonly ActionMenuItem[]
  isBusy?: boolean
  renderTrigger?: (open: () => void) => ReactNode
}

export function ActionMenu({
  accessibilityLabel,
  items,
  isBusy = false,
  renderTrigger,
}: ActionMenuProps) {
  const triggerRef = useRef<ViewInstance>(null)
  const window = useWindowDimensions()
  const [isOpen, { open, close }] = useOpen()
  const [position, setPosition] = useState<ReturnType<
    typeof placeMenuAt
  > | null>(null)

  const show = () => {
    open()
    triggerRef.current?.measureInWindow((x, y, width, height) =>
      setPosition(placeMenuAt({ x, y, width, height }, window, spacing.xs)),
    )
  }

  const choose = (onPress: () => void) => {
    close()
    onPress()
  }

  return (
    <View ref={triggerRef} collapsable={false}>
      {renderTrigger ? (
        renderTrigger(show)
      ) : (
        <IconButton
          icon="more"
          accessibilityLabel={accessibilityLabel}
          isLoading={isBusy}
          onPress={show}
        />
      )}
      {isOpen ? (
        <Modal
          transparent
          visible
          statusBarTranslucent
          animationType="fade"
          onRequestClose={close}
        >
          <Pressable
            accessible={false}
            style={styles.backdrop}
            onPress={close}
          />
          <View
            accessibilityRole="menu"
            accessibilityViewIsModal
            style={[styles.menu, position ?? styles.fallback]}
          >
            {items.map(
              ({
                key,
                label,
                icon,
                isDisabled = false,
                isDestructive = false,
                onPress,
              }) => (
                <Pressable
                  key={key}
                  accessibilityRole="menuitem"
                  accessibilityLabel={label}
                  accessibilityState={{ disabled: isDisabled }}
                  disabled={isDisabled}
                  onPress={() => choose(onPress)}
                  style={({ pressed }) => [
                    styles.item,
                    pressed && styles.pressed,
                    isDisabled && styles.disabled,
                  ]}
                >
                  <Icon
                    name={icon}
                    color={isDestructive ? 'danger' : 'brandPrimary'}
                  />
                  <Text
                    variant="body"
                    color={isDestructive ? 'danger' : 'text'}
                  >
                    {label}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        </Modal>
      ) : null}
    </View>
  )
}
