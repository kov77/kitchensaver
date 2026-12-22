import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { AllergyItem } from '@/core/types'

import { apiClient } from '../apiClient'
import { PEOPLE_QUERY_KEY, PLANS_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

export function useAddAllergies(personId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (items: AllergyItem[]) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/people/{id}/allergies/batch', {
          params: { path: { id: personId } },
          body: { items },
        }),
      ),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: PEOPLE_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
      ]),
  })
}
