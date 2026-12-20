import type { ReactNode } from 'react'
import { Modal, ScrollView, View } from 'react-native'

import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'

import { styles } from './ConfirmDialog.styles'

type ConfirmDialogProps = {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  confirmVariant?: 'primary' | 'danger'
  children?: ReactNode
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  confirmVariant = 'primary',
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal animationType="fade" transparent visible onRequestClose={onCancel}>
      <View accessibilityViewIsModal style={styles.overlay}>
        <View style={styles.dialog}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="body">{message}</Text>
          {children ? (
            <ScrollView
              style={styles.content}
              contentContainerStyle={styles.contentLines}
            >
              {children}
            </ScrollView>
          ) : null}
          <Button
            title={confirmLabel}
            variant={confirmVariant}
            onPress={onConfirm}
          />
          <Button title={cancelLabel} variant="secondary" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  )
}
