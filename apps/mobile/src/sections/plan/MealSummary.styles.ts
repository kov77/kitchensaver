import { StyleSheet } from 'react-native'

import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  details: {
    paddingLeft: sizes.dishThumbnail + spacing.md,
  },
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
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
})
