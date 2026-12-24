import { queryOptions, useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { isBodyParametersNotFound } from '../bodyParameters'
import { CACHED_READ_STALE_MS } from '../constants'
import { getBodyParametersKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function bodyParametersQuery(personId: string) {
  return queryOptions({
    queryKey: getBodyParametersKey(personId),
    meta: { skipGlobalError: true },
    staleTime: CACHED_READ_STALE_MS,
    queryFn: async () => {
      const result = await apiClient.GET(
        '/api/v1/people/{id}/body-parameters',
        { params: { path: { id: personId } } },
      )
      return isBodyParametersNotFound(result) ? null : unwrapResponse(result)
    },
  })
}

export function useBodyParameters(personId: string) {
  return useQuery(bodyParametersQuery(personId))
}
