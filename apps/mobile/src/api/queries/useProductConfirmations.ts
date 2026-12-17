import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { PRODUCT_CONFIRMATIONS_QUERY_KEY } from '../constants'
import { unwrapResponse } from '../unwrapResponse'

export function useProductConfirmations() {
  return useQuery({
    queryKey: PRODUCT_CONFIRMATIONS_QUERY_KEY,
    meta: { skipGlobalError: true },
    queryFn: async () =>
      unwrapResponse(await apiClient.GET('/api/v1/product-confirmations')),
  })
}
