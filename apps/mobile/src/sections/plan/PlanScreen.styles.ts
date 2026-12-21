import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  tools: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  card: {
    padding: spacing.lg,
    borderRadius: radius.card,
    borderWidth: sizes.inputBorderWidth,
    borderColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
})
