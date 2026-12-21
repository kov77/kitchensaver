import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  pressable: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: sizes.touchTargetMin,
  },
  image: {
    width: sizes.dishThumbnail,
    height: sizes.dishThumbnail,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceMuted,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  actions: {
    gap: spacing.xs,
  },
})
