import { useMutation, useQueryClient } from '@tanstack/react-query'

import { PLANS_QUERY_KEY, RECIPE_MARKS_QUERY_KEY } from '../constants'
import { addRecipeMark } from '../recipeMarkRequests'
import type { RecipeMarkValue } from '../types'

type SetRecipeMarkVariables = {
  mark: RecipeMarkValue
  recipeId: string
}

export function useSetRecipeMark() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: ({ mark, recipeId }: SetRecipeMarkVariables) =>
      addRecipeMark(mark, recipeId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RECIPE_MARKS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
      ])
    },
  })
}
