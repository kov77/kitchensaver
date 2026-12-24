import { StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'
import { radius } from '@/theme/radius'
import { sizes } from '@/theme/sizes'

export const styles = StyleSheet.create({
  image: {
    flexShrink: 0,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  food: {
    width: sizes.foodThumbnail,
    height: sizes.foodThumbnail,
    borderRadius: radius.thumbnail,
  },
  dish: {
    width: sizes.dishThumbnail,
    height: sizes.dishThumbnail,
    borderRadius: radius.control,
  },
  hero: {
    width: '100%',
    aspectRatio: sizes.photoAspectRatio,
    borderRadius: radius.card,
  },
  step: {
    width: '100%',
    aspectRatio: sizes.photoAspectRatio,
    borderRadius: radius.card,
  },
})
