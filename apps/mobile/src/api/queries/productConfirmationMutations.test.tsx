import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { createTestQueryClient } from '@/test-utils/renderWithQuery'

import { PLANS_QUERY_KEY, PRODUCT_CONFIRMATIONS_QUERY_KEY } from '../constants'
import type { ConfirmProductBody } from '../types'
import { useConfirmProduct } from './useConfirmProduct'
import { useRemoveProductConfirmation } from './useRemoveProductConfirmation'

jest.mock('@/api/apiClient', () => ({
  apiClient: { POST: jest.fn(), DELETE: jest.fn() },
}))

const BODY: ConfirmProductBody = {
  foodKey: 'food:bread',
  productName: 'Brand loaf',
  barcode: null,
  ingredientsText: 'wheat flour',
  declarations: [{ allergen: 'WHEAT', status: 'CONTAINS' }],
}

function setup() {
  const queryClient = createTestQueryClient()
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  }
  return { invalidate, wrapper }
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('useConfirmProduct', () => {
  it('sends the body and refreshes the confirmations and the plans', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useConfirmProduct(), { wrapper })

    result.current.mutate(BODY)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(apiClient.POST).toHaveBeenCalledWith(
      '/api/v1/product-confirmations',
      { body: BODY },
    )
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: PRODUCT_CONFIRMATIONS_QUERY_KEY,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_QUERY_KEY })
  })

  it('refreshes nothing when the server refuses', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiError(422, 'FOOD_NOT_CONFIRMABLE'))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useConfirmProduct(), { wrapper })

    result.current.mutate(BODY)

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidate).not.toHaveBeenCalled()
  })
})

describe('useRemoveProductConfirmation', () => {
  it('removes by food key and refreshes the confirmations and the plans', async () => {
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useRemoveProductConfirmation(), {
      wrapper,
    })

    result.current.mutate('food:bread')

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(apiClient.DELETE).toHaveBeenCalledWith(
      '/api/v1/product-confirmations/{foodKey}',
      { params: { path: { foodKey: 'food:bread' } } },
    )
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: PRODUCT_CONFIRMATIONS_QUERY_KEY,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_QUERY_KEY })
  })
})
