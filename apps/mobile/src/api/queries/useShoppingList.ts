import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanShoppingListKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useShoppingList(planId: string) {
  return useQuery({
    queryKey: getPlanShoppingListKey(planId),
    meta: { skipGlobalError: true },
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}/shopping-list', {
          params: { path: { id: planId } },
        }),
      ),
  })
}
