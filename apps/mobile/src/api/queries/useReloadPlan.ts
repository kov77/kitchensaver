import { useMutation } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { unwrapResponse } from '../unwrapResponse'

export function useReloadPlan() {
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (planId: string) =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}', {
          params: { path: { id: planId } },
        }),
      ),
  })
}
