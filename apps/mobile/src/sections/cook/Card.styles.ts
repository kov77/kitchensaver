import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  step: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.control,
    backgroundColor: colors.warningSoft,
  },
})
