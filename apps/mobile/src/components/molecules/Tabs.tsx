import { Pressable, View } from 'react-native'

import { Text } from '@/components/atoms/Text'

import { styles } from './Tabs.styles'

type TabsProps<Value extends string> = {
  tabs: readonly { value: Value; label: string }[]
  value: Value
  onChange: (value: Value) => void
}

export function Tabs<Value extends string>({
  tabs,
  value: selectedValue,
  onChange,
}: TabsProps<Value>) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {tabs.map(({ value, label }) => {
        const isSelected = value === selectedValue
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onChange(value)}
            style={[styles.tab, isSelected && styles.selected]}
          >
            <Text
              variant="button"
              color={isSelected ? 'brandPrimary' : 'textMuted'}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}
