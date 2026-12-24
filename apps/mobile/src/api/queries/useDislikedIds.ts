import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { CACHED_READ_STALE_MS } from '../constants'
import { getDislikedIdsKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useDislikedIds() {
  return useQuery({
    queryKey: getDislikedIdsKey(),
    meta: { skipGlobalError: true },
    staleTime: CACHED_READ_STALE_MS,
    queryFn: async () =>
      unwrapResponse(await apiClient.GET('/api/v1/disliked-recipes/ids')),
    select: ({ recipeIds }) => new Set(recipeIds),
  })
}
