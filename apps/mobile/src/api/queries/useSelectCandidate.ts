import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_QUERY_KEY } from '../constants'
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
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
  })
}
