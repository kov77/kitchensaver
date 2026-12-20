import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { RECIPE_MARKS_QUERY_KEY } from '../constants'
import { assertResponseOk } from '../unwrapResponse'

type ToggleFavoriteVariables = {
  recipeId: string
  isFavorite: boolean
}

export function useToggleFavorite() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ recipeId, isFavorite }: ToggleFavoriteVariables) =>
      assertResponseOk(
        isFavorite
          ? await apiClient.DELETE('/api/v1/favorites/{recipeId}', {
              params: { path: { recipeId } },
            })
          : await apiClient.POST('/api/v1/favorites', { body: { recipeId } }),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: RECIPE_MARKS_QUERY_KEY }),
  })
}
