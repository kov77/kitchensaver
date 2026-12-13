import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLAN_WRITE_MUTATION_KEY, PLANS_LIST_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

type SavePlanVariables = {
  planId: string
  revision: number
}

export function useSavePlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: PLAN_WRITE_MUTATION_KEY,
    meta: { skipGlobalError: true },
    mutationFn: async ({ planId, revision }: SavePlanVariables) =>
      unwrapResponse(
        await apiClient.PATCH('/api/v1/plans/{id}', {
          params: { path: { id: planId } },
          body: { revision, status: 'SAVED' },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY })
    },
  })
}
