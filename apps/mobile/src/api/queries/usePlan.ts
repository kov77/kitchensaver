import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { CACHED_READ_STALE_MS } from '../constants'
import { getPlanKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function usePlan(planId: string) {
  return useQuery({
    queryKey: getPlanKey(planId),
    meta: { skipGlobalError: true },
    staleTime: CACHED_READ_STALE_MS,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}', {
          params: { path: { id: planId } },
        }),
      ),
  })
}
