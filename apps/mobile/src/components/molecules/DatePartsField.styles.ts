import { StyleSheet } from 'react-native'

import { spacing } from '@/theme/spacing'

const PART_SHARE = 1
const YEAR_SHARE = 2

export const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  parts: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  part: {
    flex: PART_SHARE,
    gap: spacing.xs,
  },
  year: {
    flex: YEAR_SHARE,
    gap: spacing.xs,
  },
})
