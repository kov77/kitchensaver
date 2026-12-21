import type { ComponentProps, ReactNode } from 'react'
import { View } from 'react-native'

import { CatalogImage } from '@/components/atoms/CatalogImage'

import { styles } from './FoodWithThumbnail.styles'

type FoodWithThumbnailProps = {
  images: ComponentProps<typeof CatalogImage>['images']
  children: ReactNode
}

export function FoodWithThumbnail({
  images,
  children,
}: FoodWithThumbnailProps) {
  return (
    <View style={styles.row}>
      <CatalogImage images={images} size="food" />
      <View style={styles.content}>{children}</View>
    </View>
  )
}
