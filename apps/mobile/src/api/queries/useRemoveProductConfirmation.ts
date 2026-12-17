import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_QUERY_KEY, PRODUCT_CONFIRMATIONS_QUERY_KEY } from '../constants'
import { assertResponseOk } from '../unwrapResponse'

export function useRemoveProductConfirmation() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (foodKey: string) =>
      assertResponseOk(
        await apiClient.DELETE('/api/v1/product-confirmations/{foodKey}', {
          params: { path: { foodKey } },
        }),
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: PRODUCT_CONFIRMATIONS_QUERY_KEY,
        }),
        queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
      ])
    },
  })
}
