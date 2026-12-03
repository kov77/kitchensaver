import { StyleSheet } from 'react-native'

import { INACTIVE_OPACITY } from '@/components/atoms/constants'
import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: sizes.checkboxBorderWidth,
    borderColor: colors.surface,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.brandPrimary,
  },
  disabled: {
    opacity: INACTIVE_OPACITY,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: sizes.touchTargetMin,
  },
  details: {
    flex: 1,
    gap: spacing.xs,
  },
})
