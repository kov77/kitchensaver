import { queryOptions, useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanMenusKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function planMenusQuery(planId: string) {
  return queryOptions({
    queryKey: getPlanMenusKey(planId),
    meta: { skipGlobalError: true },
    staleTime: Infinity,
    refetchOnReconnect: false,
    retryOnMount: false,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}/menus', {
          params: { path: { id: planId } },
        }),
      ),
  })
}

export function usePlanMenus(planId: string) {
  return useQuery(planMenusQuery(planId))
}
