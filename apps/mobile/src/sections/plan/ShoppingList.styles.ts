import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  item: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  itemToCheck: {
    backgroundColor: colors.warningSoft,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  itemMain: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sources: {
    gap: spacing.sm,
  },
  source: {
    gap: spacing.xs,
  },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.control,
    backgroundColor: colors.warningSoft,
  },
  noticeMeal: {
    gap: spacing.xs,
    justifyContent: 'center',
    minHeight: sizes.touchTargetMin,
  },
})
