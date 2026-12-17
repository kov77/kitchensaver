import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PLANS_QUERY_KEY, PRODUCT_CONFIRMATIONS_QUERY_KEY } from '../constants'
import type { ConfirmProductBody } from '../types'
import { unwrapResponse } from '../unwrapResponse'

export function useConfirmProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalError: true },
    mutationFn: async (body: ConfirmProductBody) =>
      unwrapResponse(
        await apiClient.POST('/api/v1/product-confirmations', { body }),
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
