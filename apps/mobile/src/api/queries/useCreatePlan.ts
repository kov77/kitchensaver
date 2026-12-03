import { useMutation } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import type { CreatePlanBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

export function useCreatePlan() {
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (body: CreatePlanBody) =>
      unwrapResponse(await apiClient.POST('/api/v1/plans', { body })),
  })
}
