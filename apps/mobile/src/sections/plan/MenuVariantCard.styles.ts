import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: sizes.touchTargetMin,
    borderWidth: sizes.checkboxBorderWidth,
    borderColor: colors.surface,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.brandPrimary,
  },
  day: {
    gap: spacing.sm,
  },
})
