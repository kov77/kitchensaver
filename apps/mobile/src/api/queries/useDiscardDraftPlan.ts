import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_LIST_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

type DiscardDraftPlanVariables = {
  planId: string
  revision: number
}

export function useDiscardDraftPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ planId, revision }: DiscardDraftPlanVariables) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/discard', {
          params: { path: { id: planId } },
          body: { revision },
        }),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY }),
  })
}
