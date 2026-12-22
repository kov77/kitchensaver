import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'

import { TITLE_MAX_LINES } from './constants'
import { styles } from './BottomSheet.styles'

type BottomSheetProps = {
  title: string
  closeLabel: string
  onClose: () => void
  isBusy?: boolean
  footer?: ReactNode
  children: ReactNode
}

export function BottomSheet({
  title,
  closeLabel,
  onClose,
  isBusy = false,
  footer,
  children,
}: BottomSheetProps) {
  const close = () => {
    if (!isBusy) onClose()
  }

  return (
    <Modal animationType="slide" transparent visible onRequestClose={close}>
      <View accessibilityViewIsModal style={styles.overlay}>
        <Pressable accessible={false} style={styles.backdrop} onPress={close} />
        <SafeAreaView
          edges={['top']}
          pointerEvents="box-none"
          style={styles.frame}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.keyboard}
          >
            <SafeAreaView edges={['bottom']} style={styles.sheet}>
              <View style={styles.header}>
                <Text
                  variant="title"
                  accessibilityRole="header"
                  numberOfLines={TITLE_MAX_LINES}
                  style={styles.title}
                >
                  {title}
                </Text>
                <IconButton
                  icon="close"
                  accessibilityLabel={closeLabel}
                  isDisabled={isBusy}
                  onPress={close}
                />
              </View>
              <ScrollView
                testID="bottom-sheet-content"
                style={styles.content}
                contentContainerStyle={styles.contentLines}
                keyboardShouldPersistTaps="handled"
              >
                {children}
              </ScrollView>
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </SafeAreaView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    </Modal>
  )
}
