import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

export function useArchivePlan() {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (planId: string) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/archive', {
          params: { path: { id: planId } },
        }),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
  })
}
