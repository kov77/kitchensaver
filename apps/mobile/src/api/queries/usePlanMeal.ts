import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanMealKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

type UsePlanMealOptions = {
  planId: string
  mealId: string
}

export function usePlanMeal({ planId, mealId }: UsePlanMealOptions) {
  return useQuery({
    queryKey: getPlanMealKey(planId, mealId),
    meta: { skipGlobalError: true },
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}/meals/{mealId}', {
          params: { path: { id: planId, mealId } },
        }),
      ),
  })
}
