import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  frame: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingTop: spacing.xxl,
  },
  keyboard: {
    flexShrink: 1,
  },
  sheet: {
    flexShrink: 1,
    gap: spacing.lg,
    padding: spacing.xxl,
    borderTopLeftRadius: radius.dialog,
    borderTopRightRadius: radius.dialog,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    flex: 1,
  },
  content: {
    flexShrink: 1,
    marginHorizontal: -spacing.xxl,
  },
  contentLines: {
    gap: spacing.lg,
    paddingHorizontal: spacing.xxl,
  },
  footer: {
    gap: spacing.md,
  },
})
