import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_LIST_QUERY_KEY } from '../constants'
import { getPlanKey } from '../queryKeys'
import type { MealType } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SelectCandidateVariables = {
  planId: string
  revision: number
  mealDate: string
  mealType: MealType
  candidateId: string
}

export function useSelectCandidate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ planId, ...body }: SelectCandidateVariables) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/select-candidate', {
          params: { path: { id: planId } },
          body,
        }),
      ),
    onSettled: async (_meal, _error, { planId }) => {
      await queryClient.invalidateQueries({
        queryKey: getPlanKey(planId),
        refetchType: 'none',
      })
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getPlanKey(planId),
          exact: true,
        }),
        queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY }),
      ])
    },
  })
}
