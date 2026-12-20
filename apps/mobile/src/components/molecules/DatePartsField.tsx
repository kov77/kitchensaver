import { View } from 'react-native'

import { Input } from '@/components/atoms/Input'
import { Text } from '@/components/atoms/Text'
import type { DatePart, DateParts } from '@/utils/types'

import { DATE_PART_MAX_LENGTH } from './constants'
import { styles } from './DatePartsField.styles'

type DatePartsFieldProps = {
  label: string
  value: DateParts
  partLabels: Record<DatePart, string>
  order: readonly DatePart[]
  errorMessage?: string
  onChange: (value: DateParts) => void
}

export function DatePartsField({
  label,
  value,
  partLabels,
  order,
  errorMessage,
  onChange,
}: DatePartsFieldProps) {
  return (
    <View style={styles.container}>
      <Text variant="label" color="textMuted" accessibilityRole="header">
        {label}
      </Text>
      <View style={styles.parts}>
        {order.map((part) => (
          <View key={part} style={part === 'year' ? styles.year : styles.part}>
            <Text variant="subtitle" color="textMuted">
              {partLabels[part]}
            </Text>
            <Input
              accessibilityLabel={`${label}, ${partLabels[part]}`}
              keyboardType="number-pad"
              maxLength={DATE_PART_MAX_LENGTH[part]}
              value={value[part]}
              isInvalid={Boolean(errorMessage)}
              onChangeText={(text) => onChange({ ...value, [part]: text })}
            />
          </View>
        ))}
      </View>
      {errorMessage ? (
        <Text variant="link" color="danger" accessibilityLiveRegion="polite">
          {errorMessage}
        </Text>
      ) : null}
    </View>
  )
}
