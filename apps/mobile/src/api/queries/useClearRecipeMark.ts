import { useMutation, useQueryClient } from '@tanstack/react-query'

import { RECIPE_MARKS_QUERY_KEY } from '../constants'
import { isPlanMealKey } from '../queryKeys'
import { removeRecipeMark } from '../recipeMarkRequests'
import type { RecipeMarkValue } from '../types'

type ClearRecipeMarkVariables = {
  mark: RecipeMarkValue
  recipeId: string
}

export function useClearRecipeMark() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: ({ mark, recipeId }: ClearRecipeMarkVariables) =>
      removeRecipeMark(mark, recipeId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RECIPE_MARKS_QUERY_KEY }),
        queryClient.invalidateQueries({
          predicate: ({ queryKey }) => isPlanMealKey(queryKey),
        }),
      ])
    },
  })
}
