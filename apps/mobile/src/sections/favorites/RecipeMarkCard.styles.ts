import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  summary: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
})
