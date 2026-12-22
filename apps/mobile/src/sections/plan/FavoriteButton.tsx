import { useTranslation } from 'react-i18next'

import { useFavoriteIds } from '@/api/queries/useFavoriteIds'
import { useToggleFavorite } from '@/api/queries/useToggleFavorite'
import { IconButton } from '@/components/atoms/IconButton'

type FavoriteButtonProps = {
  recipeId: string
  title: string
}

export function FavoriteButton({ recipeId, title }: FavoriteButtonProps) {
  const { t } = useTranslation('plan')
  const { data: favoriteIds } = useFavoriteIds()
  const { mutate: toggle, isPending } = useToggleFavorite()
  const isFavorite = favoriteIds?.has(recipeId) ?? false

  return (
    <IconButton
      icon={isFavorite ? 'favoriteOn' : 'favorite'}
      accessibilityLabel={
        isFavorite
          ? t('favorite-remove', { title })
          : t('favorite-add', { title })
      }
      isLoading={isPending}
      isDisabled={favoriteIds === undefined}
      onPress={() => toggle({ recipeId, isFavorite })}
    />
  )
}
