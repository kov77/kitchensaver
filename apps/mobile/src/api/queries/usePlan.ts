import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function usePlan(planId: string) {
  return useQuery({
    queryKey: getPlanKey(planId),
    meta: { skipGlobalError: true },
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}', {
          params: { path: { id: planId } },
        }),
      ),
  })
}
