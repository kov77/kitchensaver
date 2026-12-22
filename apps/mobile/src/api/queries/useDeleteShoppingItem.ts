import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanShoppingListKey } from '../queryKeys'
import { assertResponseOk } from '../unwrapResponse'

type DeleteShoppingItemVariables = {
  itemId: string
  revision: number
}

export function useDeleteShoppingItem(planId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ itemId, revision }: DeleteShoppingItemVariables) =>
      assertResponseOk(
        await apiClient.DELETE('/api/v1/plans/{id}/shopping-items/{itemId}', {
          params: { path: { id: planId, itemId }, query: { revision } },
        }),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: getPlanShoppingListKey(planId),
      }),
  })
}
