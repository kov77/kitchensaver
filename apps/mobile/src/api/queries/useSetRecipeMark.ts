import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_QUERY_KEY, RECIPE_MARKS_QUERY_KEY } from '../constants'
import type { RecipeMarkValue } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SetRecipeMarkVariables = {
  mark: RecipeMarkValue
  recipeId: string
}

export function useSetRecipeMark() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ mark, recipeId }: SetRecipeMarkVariables) => {
      const body = { recipeId }
      return mark === 'FAVORITE'
        ? unwrapResponse(await apiClient.POST('/api/v1/favorites', { body }))
        : unwrapResponse(
            await apiClient.POST('/api/v1/disliked-recipes', { body }),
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
