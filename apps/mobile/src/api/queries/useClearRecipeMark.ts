import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_QUERY_KEY, RECIPE_MARKS_QUERY_KEY } from '../constants'
import type { RecipeMarkValue } from '../types'
import { assertResponseOk } from '../unwrapResponse'

type ClearRecipeMarkVariables = {
  mark: RecipeMarkValue
  recipeId: string
}

export function useClearRecipeMark() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ mark, recipeId }: ClearRecipeMarkVariables) => {
      const params = { path: { recipeId } }
      assertResponseOk(
        mark === 'FAVORITE'
          ? await apiClient.DELETE('/api/v1/favorites/{recipeId}', { params })
          : await apiClient.DELETE('/api/v1/disliked-recipes/{recipeId}', {
              params,
            }),
      )
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RECIPE_MARKS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
      ])
    },
  })
}
