import { StyleSheet } from 'react-native'

import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'

import { INACTIVE_OPACITY } from './constants'

export const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.touchTargetMin,
    height: sizes.touchTargetMin,
    borderRadius: radius.control,
  },
  inactive: {
    opacity: INACTIVE_OPACITY,
  },
})
