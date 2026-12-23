import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PEOPLE_LIST_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

export function usePeople({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: PEOPLE_LIST_QUERY_KEY,
    meta: { skipGlobalError: true },
    enabled,
    queryFn: async () => unwrapResponse(await apiClient.GET('/api/v1/people')),
  })
}
