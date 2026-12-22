import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanShoppingListKey } from '../queryKeys'
import type { PutShoppingItemBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SaveShoppingItemVariables = {
  itemId: string
  body: PutShoppingItemBody
}

export function useSaveShoppingItem(planId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ itemId, body }: SaveShoppingItemVariables) =>
      unwrapResponse(
        await apiClient.PUT('/api/v1/plans/{id}/shopping-items/{itemId}', {
          params: { path: { id: planId, itemId } },
          body,
        }),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: getPlanShoppingListKey(planId),
      }),
  })
}
