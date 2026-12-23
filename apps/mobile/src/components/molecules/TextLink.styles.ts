import { StyleSheet } from 'react-native'

import { fontFamily } from '@/theme/fonts'
import { sizes } from '@/theme/sizes'

export const styles = StyleSheet.create({
  link: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: sizes.touchTargetMin,
  },
  text: {
    fontFamily: fontFamily.bold,
    textDecorationLine: 'underline',
  },
})
