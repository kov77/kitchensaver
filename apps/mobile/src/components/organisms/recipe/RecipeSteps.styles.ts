import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  page: {
    alignSelf: 'flex-start',
    gap: spacing.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headingText: {
    flex: 1,
    gap: spacing.xs,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: sizes.stepDot,
    height: sizes.stepDot,
    borderRadius: sizes.stepDot / 2,
    backgroundColor: colors.surfaceMuted,
  },
  dotCurrent: {
    backgroundColor: colors.brandPrimary,
  },
})
