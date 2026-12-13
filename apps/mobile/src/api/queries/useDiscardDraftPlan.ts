import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_LIST_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

export function useDiscardDraftPlan() {
  const queryClient = useQueryClient()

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
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY })
    },
  })
}
