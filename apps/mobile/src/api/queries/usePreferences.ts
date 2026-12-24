import { queryOptions, useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { CACHED_READ_STALE_MS } from '../constants'
import { getPreferencesKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function preferencesQuery(personId: string) {
  return queryOptions({
    queryKey: getPreferencesKey(personId),
    meta: { skipGlobalError: true },
    staleTime: CACHED_READ_STALE_MS,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/people/{id}/preferences', {
          params: { path: { id: personId } },
        }),
      ),
  })
}

export function usePreferences(personId: string) {
  return useQuery(preferencesQuery(personId))
}
