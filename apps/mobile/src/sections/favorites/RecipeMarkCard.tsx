import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { RecipeMarkCard as RecipeMarkCardData } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Text } from '@/components/atoms/Text'

import { styles } from './RecipeMarkCard.styles'

type RecipeMarkCardProps = {
  recipe: RecipeMarkCardData
  isDisabled: boolean
  isRemoving: boolean
  onRemove: () => void
}

export function RecipeMarkCard({
  recipe,
  isDisabled,
  isRemoving,
  onRemove,
}: RecipeMarkCardProps) {
  const { t } = useTranslation('favorites')

  return (
    <View style={styles.card}>
      <View style={styles.summary}>
        <CatalogImage images={recipe.images} size="dish" />
        <View style={styles.text}>
          <Text variant="button">{recipe.title}</Text>
          <Text variant="subtitle" color="textMuted">
            {t('meta', {
              cuisine: recipe.cuisine,
              minutes: recipe.totalMinutes,
            })}
          </Text>
        </View>
      </View>
      <Button
        title={t('remove')}
        accessibilityLabel={t('remove-label', { title: recipe.title })}
        variant="secondary"
        isDisabled={isDisabled}
        isLoading={isRemoving}
        onPress={onRemove}
      />
    </View>
  )
}
