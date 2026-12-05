import { useMutation } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { unwrapResponse } from '../unwrapResponse'

export function useDiscardDraftPlan() {
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (planId: string) => {
      const { status } = unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}', {
          params: { path: { id: planId } },
        }),
      )
      if (status !== 'DRAFT') return { status, isDiscarded: false }
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/archive', {
          params: { path: { id: planId } },
        }),
      )
      return { status, isDiscarded: true }
    },
  })
}
