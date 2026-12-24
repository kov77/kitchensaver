import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_LIST_QUERY_KEY } from '../constants'
import type { CreatePlanBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type CreatePlanInput = {
  body: CreatePlanBody
  idempotencyKey: string
}

export function useCreatePlan() {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ body, idempotencyKey }: CreatePlanInput) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans', {
          body,
          params: { header: { 'Idempotency-Key': idempotencyKey } },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANS_LIST_QUERY_KEY })
    },
  })
}
