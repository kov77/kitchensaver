import { useQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getConfirmableFoodsKey } from '../queryKeys'
import { unwrapResponse } from '../unwrapResponse'

export function useConfirmableFoods() {
  return useQuery({
    queryKey: getConfirmableFoodsKey(),
    meta: { skipGlobalError: true },
    queryFn: async () =>
      unwrapResponse(
        await apiClient.GET('/api/v1/product-confirmations/foods'),
      ),
  })
}
