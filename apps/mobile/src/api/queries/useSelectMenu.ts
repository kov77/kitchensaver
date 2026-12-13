import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLAN_WRITE_MUTATION_KEY, PLANS_LIST_QUERY_KEY } from '../constants'
import type { SelectMenuBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SelectMenuVariables = {
  planId: string
  body: SelectMenuBody
}

export function useSelectMenu() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: PLAN_WRITE_MUTATION_KEY,
    meta: { skipGlobalError: true },
    mutationFn: async ({ planId, body }: SelectMenuVariables) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans/{id}/select-menu', {
          params: { path: { id: planId } },
          body,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY })
    },
  })
}
