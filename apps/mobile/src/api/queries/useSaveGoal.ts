import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { GoalDraft } from '@/core/types'
import { toSaveGoalBody } from '@/utils/goal'

import { apiClient } from '../apiClient'
import { PEOPLE_LIST_QUERY_KEY } from '../constants'
import { getPersonKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useSaveGoal(personId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (draft: GoalDraft) =>
      unwrapResponse(
        await apiClient.PUT('/api/v1/people/{id}/goal', {
          params: { path: { id: personId } },
          body: toSaveGoalBody(draft),
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getPersonKey(personId),
          exact: true,
        }),
        queryClient.invalidateQueries({ queryKey: PEOPLE_LIST_QUERY_KEY }),
      ]),
  })
}
