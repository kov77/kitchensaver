import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    borderWidth: sizes.inputBorderWidth,
    borderColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
  image: {
    height: sizes.dishImage,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceMuted,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    gap: spacing.xs,
  },
  details: {
    gap: spacing.xs,
  },
})
