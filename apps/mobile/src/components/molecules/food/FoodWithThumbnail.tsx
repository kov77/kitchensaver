import { type ReactNode, useState } from 'react'
import { Image, View } from 'react-native'

import { styles } from './FoodWithThumbnail.styles'
import { findFoodThumbnail } from './utils'

type FoodWithThumbnailProps = {
  foodKey: string
  form: string
  revision?: number
  children: ReactNode
}

export function FoodWithThumbnail({
  foodKey,
  form,
  revision,
  children,
}: FoodWithThumbnailProps) {
  const [hasFailed, setHasFailed] = useState(false)
  const source = findFoodThumbnail(foodKey, form, revision)

  return (
    <View style={styles.row}>
      {source !== undefined && !hasFailed ? (
        <Image
          testID="food-thumbnail"
          source={source}
          resizeMode="contain"
          accessible={false}
          importantForAccessibility="no"
          style={styles.thumbnail}
          onError={() => setHasFailed(true)}
        />
      ) : (
        <View
          testID="food-thumbnail-placeholder"
          importantForAccessibility="no"
          style={styles.thumbnail}
        />
      )}
      <View style={styles.content}>{children}</View>
    </View>
  )
}
