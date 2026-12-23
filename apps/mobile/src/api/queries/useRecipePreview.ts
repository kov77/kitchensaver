import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getRecipePreviewKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useRecipePreview(recipeVersionId: string) {
  return useQuery({
    queryKey: getRecipePreviewKey(recipeVersionId),
    meta: { skipGlobalError: true },
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/recipes/{recipeVersionId}', {
          params: { path: { recipeVersionId } },
        }),
      ),
  })
}
