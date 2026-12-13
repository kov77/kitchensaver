import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLAN_WRITE_MUTATION_KEY, PLANS_LIST_QUERY_KEY } from '../constants'
import type { SelectCandidateBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SelectCandidateVariables = {
  planId: string
  body: SelectCandidateBody
}

export function useSelectCandidate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: PLAN_WRITE_MUTATION_KEY,
    meta: { skipGlobalError: true },
    mutationFn: async ({ planId, body }: SelectCandidateVariables) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/select-candidate', {
          params: { path: { id: planId } },
          body,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY })
    },
  })
}
