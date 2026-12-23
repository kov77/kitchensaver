import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { sizes } from '@/theme/sizes'

export const styles = StyleSheet.create({
  badge: {
    width: sizes.illustration,
    height: sizes.illustration,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: sizes.illustration / 2,
    backgroundColor: colors.brandSoft,
  },
})
