import { useDislikedIds } from '@/api/queries/useDislikedIds'
import { useFavoriteIds } from '@/api/queries/useFavoriteIds'
import { useToggleRecipeMark } from '@/api/queries/useToggleRecipeMark'
import type { RecipeMarkValue } from '@/api/types'

export function useRecipeMark(recipeId: string) {
  const { data: favoriteIds } = useFavoriteIds()
  const { data: dislikedIds } = useDislikedIds()
  const { mutate, isPending } = useToggleRecipeMark()
  const isFavorite = favoriteIds?.has(recipeId) ?? false
  const isNotForMe = !isFavorite && (dislikedIds?.has(recipeId) ?? false)

  return {
    isFavorite,
    isNotForMe,
    isPending,
    canToggleFavorite: favoriteIds !== undefined && !isPending,
    canToggleNotForMe:
      favoriteIds !== undefined && dislikedIds !== undefined && !isPending,
    toggle: (mark: RecipeMarkValue) =>
      mutate({
        mark,
        recipeId,
        isMarked: mark === 'FAVORITE' ? isFavorite : isNotForMe,
      }),
  }
}
