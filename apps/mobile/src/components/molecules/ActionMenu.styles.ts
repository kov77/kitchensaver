import { StyleSheet } from 'react-native'

import { INACTIVE_OPACITY } from '@/components/atoms/constants'
import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

import { MENU_SHADOW_OPACITY } from './constants'

export const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  menu: {
    position: 'absolute',
    minWidth: sizes.menuMinWidth,
    paddingVertical: spacing.xs,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    shadowColor: colors.text,
    shadowOpacity: MENU_SHADOW_OPACITY,
    shadowRadius: sizes.menuShadowRadius,
    shadowOffset: { width: 0, height: sizes.menuShadowOffset },
    elevation: sizes.menuElevation,
  },
  fallback: {
    right: spacing.lg,
    top: spacing.xxl,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: sizes.touchTargetMin,
    paddingHorizontal: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  disabled: {
    opacity: INACTIVE_OPACITY,
  },
})
