import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { View } from 'react-native'

import { colors } from '@/theme/colors'
import { sizes } from '@/theme/sizes'

import { ILLUSTRATION_NAMES } from './constants'
import { styles } from './Illustration.styles'

type IllustrationProps = {
  name: keyof typeof ILLUSTRATION_NAMES
}

export function Illustration({ name }: IllustrationProps) {
  return (
    <View
      testID="illustration"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.badge}
    >
      <MaterialCommunityIcons
        name={ILLUSTRATION_NAMES[name]}
        size={sizes.illustrationIcon}
        color={colors.brandPrimary}
      />
    </View>
  )
}
