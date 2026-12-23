import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanCandidatesKey } from '../queryKeys'
import type { MealType } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SlotRequest = {
  mealDate: string
  mealType: MealType
}

export function usePlanCandidates(
  planId: string,
  { mealDate, mealType }: SlotRequest,
  excludedCandidateIds: readonly string[],
) {
  return useQuery({
    queryKey: getPlanCandidatesKey(
      planId,
      mealDate,
      mealType,
      excludedCandidateIds,
    ),
    meta: { skipGlobalError: true },
    refetchOnReconnect: false,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/plans/{id}/candidates', {
          params: {
            path: { id: planId },
            query: {
              mealDate,
              mealType,
              excludedCandidateIds: [...excludedCandidateIds],
            },
          },
        }),
      ),
  })
}
