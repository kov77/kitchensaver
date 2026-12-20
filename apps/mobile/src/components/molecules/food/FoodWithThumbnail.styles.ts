import { StyleSheet } from 'react-native'

import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'
import { spacing } from '@/theme/spacing'

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  thumbnail: {
    width: sizes.foodThumbnail,
    height: sizes.foodThumbnail,
    borderRadius: radius.thumbnail,
    flexShrink: 0,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
})
