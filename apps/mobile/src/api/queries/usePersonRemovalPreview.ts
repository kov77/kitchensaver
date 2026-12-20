import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPersonRemovalKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function usePersonRemovalPreview(personId: string, enabled: boolean) {
  return useQuery({
    queryKey: getPersonRemovalKey(personId),
    meta: { skipGlobalError: true },
    enabled,
    gcTime: 0,
    staleTime: 0,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/people/{id}/removal-preview', {
          params: { path: { id: personId } },
        }),
      ),
  })
}
