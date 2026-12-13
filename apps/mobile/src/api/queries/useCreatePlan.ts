import { useMutation } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import type { CreatePlanBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type CreatePlanInput = {
  body: CreatePlanBody
  idempotencyKey: string
}

export function useCreatePlan() {
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ body, idempotencyKey }: CreatePlanInput) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/plans', {
          body,
          params: { header: { 'Idempotency-Key': idempotencyKey } },
        }),
      ),
  })
}
