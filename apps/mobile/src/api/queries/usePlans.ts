import { useInfiniteQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlansListKey } from '../queryKeys'
import type { PlanListFilter } from '../types'
import { unwrapResponse } from '../unwrapResponse'

const FIRST_PAGE_CURSOR: string | undefined = undefined

export function usePlans(status: PlanListFilter = 'open') {
  return useInfiniteQuery({
    queryKey: getPlansListKey(status),
    meta: { skipGlobalError: true },
    initialPageParam: FIRST_PAGE_CURSOR,
    queryFn: async ({ pageParam }) =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans', {
          params: { query: { status, cursor: pageParam } },
        }),
      ),
    getNextPageParam: ({ nextCursor }) => nextCursor ?? undefined,
  })
}
