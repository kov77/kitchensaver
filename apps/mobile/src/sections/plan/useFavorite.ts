import { useFavoriteIds } from '@/api/queries/useFavoriteIds'
import { useToggleFavorite } from '@/api/queries/useToggleFavorite'

export function useFavorite(recipeId: string) {
  const { data: favoriteIds } = useFavoriteIds()
  const { mutate, isPending } = useToggleFavorite()
  const isFavorite = favoriteIds?.has(recipeId) ?? false

  return {
    isFavorite,
    isPending,
    isReady: favoriteIds !== undefined,
    toggle: () => mutate({ recipeId, isFavorite }),
  }
}
