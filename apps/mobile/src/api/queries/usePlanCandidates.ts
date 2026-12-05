import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanCandidatesKey } from '../queryKeys'
import type { PlanSlot } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type UsePlanCandidatesOptions = {
  planId: string
  slot: PlanSlot
}

export function usePlanCandidates({ planId, slot }: UsePlanCandidatesOptions) {
  return useQuery({
    queryKey: getPlanCandidatesKey(planId, slot),
    meta: { skipGlobalError: true },
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}/candidates', {
          params: { path: { id: planId }, query: slot },
        }),
      ),
  })
}
