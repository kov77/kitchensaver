import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  slot: {
    gap: spacing.xs,
  },
  card: {
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: sizes.inputBorderWidth,
    borderColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  underText: {
    paddingLeft: sizes.checkbox + spacing.md + sizes.dishThumbnail + spacing.md,
  },
})
