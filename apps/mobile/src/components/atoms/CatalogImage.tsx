import { Image } from 'expo-image'
import { View } from 'react-native'

import { styles } from './CatalogImage.styles'
import { IMAGE_TRANSITION_MS } from './constants'

type CatalogImageSource = {
  url: string
  width: number
  height: number
}

type CatalogImageProps = {
  images: readonly CatalogImageSource[]
  size: 'food' | 'dish' | 'hero'
  onError?: () => void
}

export function CatalogImage({ images, size, onError }: CatalogImageProps) {
  const style = [styles.image, styles[size]]
  const [first] = images

  if (!first) {
    return (
      <View
        testID="catalog-image-placeholder"
        importantForAccessibility="no"
        style={style}
      />
    )
  }

  return (
    <Image
      testID="catalog-image"
      source={images.map(({ url, width, height }) => ({
        uri: url,
        width,
        height,
      }))}
      recyclingKey={first.url}
      cachePolicy="memory-disk"
      contentFit="cover"
      transition={IMAGE_TRANSITION_MS}
      accessible={false}
      onError={onError}
      style={style}
    />
  )
}
