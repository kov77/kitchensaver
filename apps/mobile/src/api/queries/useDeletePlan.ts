import { useMutation, useQueryClient } from '@tanstack/react-query'

import { PLAN_NOT_FOUND_ERROR_CODE } from '@/core/constants'

import { apiClient } from '../apiClient'
import { PLANS_LIST_QUERY_KEY } from '../constants'
import { getPlanKey } from '../queryKeys'
import { assertResponseOk, hasErrorCode } from '../unwrapResponse'

type DeletePlanVariables = {
  planId: string
  revision: number
}

export function useDeletePlan() {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ planId, revision }: DeletePlanVariables) => {
      const result = await apiClient.DELETE('/api/v1/plans/{id}', {
        params: { path: { id: planId }, query: { revision } },
      })
      if (hasErrorCode(result, PLAN_NOT_FOUND_ERROR_CODE)) return
      assertResponseOk(result)
    },
    onSettled: async (_data, error, { planId }) => {
      await queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY })
      if (!error) queryClient.removeQueries({ queryKey: getPlanKey(planId) })
    },
  })
}
