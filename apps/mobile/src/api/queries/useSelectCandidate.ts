import { useMutation } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import type { SelectCandidateBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SelectCandidateVariables = {
  planId: string
  body: SelectCandidateBody
}

export function useSelectCandidate() {
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ planId, body }: SelectCandidateVariables) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/select-candidate', {
          params: { path: { id: planId } },
          body,
        }),
      ),
  })
}
