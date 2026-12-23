import type { ReactNode } from 'react'
import { View, type TextInputProps } from 'react-native'

import { Input } from '@/components/atoms/Input'
import { Text } from '@/components/atoms/Text'

import { styles } from './TextField.styles'

type TextFieldProps = TextInputProps & {
  label?: string
  hint?: string
  errorMessage?: string
  accessory?: ReactNode
}

export function TextField({
  label,
  hint,
  errorMessage,
  accessory,
  ...inputProps
}: TextFieldProps) {
  return (
    <View style={styles.container}>
      {label ? (
        <Text variant="label" color="textMuted">
          {label}
        </Text>
      ) : null}
      <Input
        accessibilityLabel={label}
        isInvalid={Boolean(errorMessage)}
        accessory={accessory}
        {...inputProps}
      />
      {errorMessage ? (
        <Text variant="link" color="danger" accessibilityLiveRegion="polite">
          {errorMessage}
        </Text>
      ) : null}
      {hint ? (
        <Text variant="subtitle" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  )
}
