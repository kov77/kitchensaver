import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getFavoriteIdsKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useFavoriteIds() {
  return useQuery({
    queryKey: getFavoriteIdsKey(),
    meta: { skipGlobalError: true },
    queryFn: async () =>
      unwrapResponse(await apiClient.GET('/api/v1/favorites/ids')),
    select: ({ recipeIds }) => new Set(recipeIds),
  })
}
