import { useInfiniteQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_LIST_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

const FIRST_PAGE_CURSOR: string | undefined = undefined

export function usePlans() {
  return useInfiniteQuery({
    queryKey: PLANS_LIST_QUERY_KEY,
    meta: { skipGlobalError: true },
    initialPageParam: FIRST_PAGE_CURSOR,
    queryFn: async ({ pageParam }) =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans', {
          params: { query: { cursor: pageParam } },
        }),
      ),
    getNextPageParam: ({ nextCursor }) => nextCursor ?? undefined,
  })
}
