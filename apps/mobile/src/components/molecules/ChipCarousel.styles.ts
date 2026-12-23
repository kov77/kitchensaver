import { StyleSheet } from 'react-native'

import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  scroll: {
    flex: 1,
  },
  options: {
    gap: spacing.sm,
  },
})
