import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanMenusKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function usePlanMenus(planId: string) {
  return useQuery({
    queryKey: getPlanMenusKey(planId),
    meta: { skipGlobalError: true },
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnReconnect: false,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}/menus', {
          params: { path: { id: planId } },
        }),
      ),
  })
}
