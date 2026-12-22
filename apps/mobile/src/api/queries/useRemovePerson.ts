import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PEOPLE_LIST_QUERY_KEY, PLANS_QUERY_KEY } from '../constants'
import { getPersonKey } from '../queryKeys'
import type { PersonRemovalPreview } from '../types'
import { assertResponseOk } from '../unwrapResponse'

export function useRemovePerson(personId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async ({ plans }: PersonRemovalPreview) =>
      assertResponseOk(
        await apiClient.POST('/api/v1/people/{id}/remove', {
          params: { path: { id: personId } },
          body: {
            plans: plans.map(({ planId, revision }) => ({ planId, revision })),
          },
        }),
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: PEOPLE_LIST_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
      ])
      queryClient.removeQueries({ queryKey: getPersonKey(personId) })
    },
  })
}
