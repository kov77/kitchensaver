import { queryOptions, useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { CACHED_READ_STALE_MS } from '../constants'
import { getExclusionsKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function exclusionsQuery(personId: string) {
  return queryOptions({
    queryKey: getExclusionsKey(personId),
    meta: { skipGlobalError: true },
    staleTime: CACHED_READ_STALE_MS,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/people/{id}/exclusions', {
          params: { path: { id: personId } },
        }),
      ),
  })
}

export function useExclusions(personId: string) {
  return useQuery(exclusionsQuery(personId))
}
