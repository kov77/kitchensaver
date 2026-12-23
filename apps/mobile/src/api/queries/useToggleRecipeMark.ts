import { useMutation, useQueryClient } from '@tanstack/react-query'

import { RECIPE_MARKS_QUERY_KEY } from '../constants'
import { addRecipeMark, removeRecipeMark } from '../recipeMarkRequests'
import type { RecipeMarkValue } from '../types'

type ToggleRecipeMarkVariables = {
  mark: RecipeMarkValue
  recipeId: string
  isMarked: boolean
}

export function useToggleRecipeMark() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      mark,
      recipeId,
      isMarked,
    }: ToggleRecipeMarkVariables) => {
      if (isMarked) return removeRecipeMark(mark, recipeId)
      await addRecipeMark(mark, recipeId)
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: RECIPE_MARKS_QUERY_KEY }),
  })
}
