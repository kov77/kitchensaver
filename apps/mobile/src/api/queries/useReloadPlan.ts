import { useMutation } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLAN_WRITE_MUTATION_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

export function useReloadPlan() {
  return useMutation({
    mutationKey: PLAN_WRITE_MUTATION_KEY,
    meta: { skipGlobalError: true },
    mutationFn: async (planId: string) =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}', {
          params: { path: { id: planId } },
        }),
      ),
  })
}
