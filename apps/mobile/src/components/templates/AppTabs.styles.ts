import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { sizes } from '@/theme/sizes'
import { typography } from '@/theme/typography'

export const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.surfaceMuted,
  },
  item: {
    minHeight: sizes.touchTargetMin,
    justifyContent: 'center',
  },
  hiddenIcon: {
    display: 'none',
  },
  label: {
    ...typography.button,
  },
  active: {
    color: colors.brandPrimary,
  },
  inactive: {
    color: colors.textMuted,
  },
})
