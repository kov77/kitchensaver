import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getPlanShoppingListKey } from '../queryKeys'
import type { FoodForm, PutShoppingMarkBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

type SetShoppingMarkVariables = {
  foodKey: string
  form: FoodForm
  body: PutShoppingMarkBody
}

export function useSetShoppingMark(planId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ foodKey, form, body }: SetShoppingMarkVariables) =>
      unwrapResponse(
        await apiClient.PUT(
          '/api/v1/plans/{id}/shopping-marks/{foodKey}/{form}',
          { params: { path: { id: planId, foodKey, form } }, body },
        ),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: getPlanShoppingListKey(planId),
      }),
  })
}
