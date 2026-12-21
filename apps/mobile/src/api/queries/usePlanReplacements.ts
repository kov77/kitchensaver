import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanReplacementsKey } from '../queryKeys'
import type { PreviewReplacementsBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

export function usePlanReplacements(
  planId: string,
  body: PreviewReplacementsBody,
) {
  return useQuery({
    queryKey: getPlanReplacementsKey(planId, body),
    meta: { skipGlobalError: true },
    gcTime: 0,
    refetchOnReconnect: false,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/preview-replacements', {
          params: { path: { id: planId } },
          body,
        }),
      ),
  })
}
