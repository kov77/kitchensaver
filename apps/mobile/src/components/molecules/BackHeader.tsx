import { View } from 'react-native'

import { IconButton } from '@/components/atoms/IconButton'

import { styles } from './BackHeader.styles'

type BackHeaderProps = {
  label: string
  onBack: () => void
  isDisabled?: boolean
}

export function BackHeader({
  label,
  onBack,
  isDisabled = false,
}: BackHeaderProps) {
  return (
    <View style={styles.container}>
      <IconButton
        icon="previous"
        accessibilityLabel={label}
        isDisabled={isDisabled}
        onPress={onBack}
      />
    </View>
  )
}
