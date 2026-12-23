import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { RecipeMarkCard as RecipeMarkCardData } from '@/api/types'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Text } from '@/components/atoms/Text'
import { ActionMenu } from '@/components/molecules/ActionMenu'
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog'
import { useOpen } from '@/utils/useOpen'

import { FavoriteRecipeSheet } from './FavoriteRecipeSheet'
import { styles } from './RecipeMarkCard.styles'

type RecipeMarkCardProps = {
  recipe: RecipeMarkCardData
  isDisabled: boolean
  isRemoving: boolean
  removeTitle: string
  removeMessage: string
  onRemove: (onSettled: () => void) => void
}

export function RecipeMarkCard({
  recipe: { recipeVersionId, title, images, cuisine, totalMinutes },
  isDisabled,
  isRemoving,
  removeTitle,
  removeMessage,
  onRemove,
}: RecipeMarkCardProps) {
  const { t } = useTranslation('favorites')
  const [isRecipeOpen, { open: openRecipe, close: closeRecipe }] = useOpen()
  const [isAsking, { open: ask, close: cancel }] = useOpen()
  const meta = t('meta', { cuisine, minutes: totalMinutes })

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${meta}`}
        accessibilityHint={t('open-hint')}
        onPress={openRecipe}
        style={styles.summary}
      >
        <CatalogImage images={images} size="dish" />
        <View style={styles.text}>
          <Text variant="button">{title}</Text>
          <Text variant="subtitle" color="textMuted">
            {meta}
          </Text>
        </View>
      </Pressable>
      <ActionMenu
        accessibilityLabel={t('actions-label', { title })}
        isBusy={isRemoving}
        items={[
          {
            key: 'recipe',
            label: t('view-recipe'),
            icon: 'recipe',
            onPress: openRecipe,
          },
          {
            key: 'remove',
            label: t('remove'),
            icon: 'delete',
            isDisabled,
            isDestructive: true,
            onPress: ask,
          },
        ]}
      />
      {isRecipeOpen ? (
        <FavoriteRecipeSheet
          recipeVersionId={recipeVersionId}
          title={title}
          onClose={closeRecipe}
        />
      ) : null}
      {isAsking ? (
        <ConfirmDialog
          title={removeTitle}
          message={removeMessage}
          confirmLabel={t('remove')}
          cancelLabel={t('cancel')}
          confirmVariant="danger"
          isConfirming={isRemoving}
          onConfirm={() => onRemove(cancel)}
          onCancel={cancel}
        />
      ) : null}
    </View>
  )
}
