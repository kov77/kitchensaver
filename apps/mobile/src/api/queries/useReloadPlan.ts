import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useReloadPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (planId: string) =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}', {
          params: { path: { id: planId } },
        }),
      ),
    onSuccess: (plan, planId) => {
      queryClient.setQueryData(getPlanKey(planId), plan)
    },
  })
}
