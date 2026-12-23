import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getDislikedIdsKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useDislikedIds() {
  return useQuery({
    queryKey: getDislikedIdsKey(),
    meta: { skipGlobalError: true },
    queryFn: async () =>
      unwrapResponse(await apiClient.GET('/api/v1/disliked-recipes/ids')),
    select: ({ recipeIds }) => new Set(recipeIds),
  })
}
