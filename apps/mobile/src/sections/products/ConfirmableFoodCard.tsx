import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ConfirmableFood } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { FoodWithThumbnail } from '@/components/molecules/food/FoodWithThumbnail'

import { styles } from './ProductCard.styles'

type ConfirmableFoodCardProps = {
  food: ConfirmableFood
  onConfirm: () => void
}

export function ConfirmableFoodCard({
  food,
  onConfirm,
}: ConfirmableFoodCardProps) {
  const { t } = useTranslation('products')

  return (
    <View style={styles.card}>
      <FoodWithThumbnail images={food.images}>
        <Text variant="button">{food.name}</Text>
        <Text variant="subtitle" color="textMuted">
          {t('food-dishes', { count: food.recipeCount })}
        </Text>
        {food.onlyUnverifiedCount > 0 ? (
          <Text variant="subtitle" color="textMuted">
            {t('food-dishes-only', { count: food.onlyUnverifiedCount })}
          </Text>
        ) : null}
      </FoodWithThumbnail>
      <Button
        title={t('confirm')}
        accessibilityLabel={t('confirm-label', { title: food.name })}
        variant="secondary"
        onPress={onConfirm}
      />
    </View>
  )
}
