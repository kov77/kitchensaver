import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  row: {
    gap: spacing.xs,
    minHeight: sizes.touchTargetMin,
    padding: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceMuted,
  },
})
