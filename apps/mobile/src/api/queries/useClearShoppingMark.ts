import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanShoppingListKey } from '../queryKeys'
import type { FoodForm } from '../types'
import { assertResponseOk } from '../unwrapResponse'

type ClearShoppingMarkVariables = {
  foodKey: string
  form: FoodForm
  revision: number
}

export function useClearShoppingMark(planId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      foodKey,
      form,
      revision,
    }: ClearShoppingMarkVariables) =>
      assertResponseOk(
        await apiClient.DELETE(
          '/api/v1/plans/{id}/shopping-marks/{foodKey}/{form}',
          {
            params: {
              path: { id: planId, foodKey, form },
              query: { revision },
            },
          },
        ),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: getPlanShoppingListKey(planId),
      }),
  })
}
