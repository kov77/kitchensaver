import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { createTestQueryClient } from '@/test-utils/renderWithQuery'

import { PLANS_QUERY_KEY, RECIPE_MARKS_QUERY_KEY } from '../constants'
import { useClearRecipeMark } from './useClearRecipeMark'
import { useSetRecipeMark } from './useSetRecipeMark'

jest.mock('@/api/apiClient', () => ({
  apiClient: { POST: jest.fn(), DELETE: jest.fn() },
}))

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

describe('recipe mark mutations', () => {
  it('refresh both lists and the open meal after a mark is set', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useSetRecipeMark(), { wrapper })

    result.current.mutate({ mark: 'NOT_FOR_ME', recipeId: 'recipe-1' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: RECIPE_MARKS_QUERY_KEY,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_QUERY_KEY })
  })

  it('refresh both lists and the open meal after a mark is cleared', async () => {
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useClearRecipeMark(), { wrapper })

    result.current.mutate({ mark: 'FAVORITE', recipeId: 'recipe-1' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: RECIPE_MARKS_QUERY_KEY,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_QUERY_KEY })
  })

  it('refresh nothing when the request fails', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiError(404, 'RECIPE_NOT_FOUND'))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useSetRecipeMark(), { wrapper })

    result.current.mutate({ mark: 'FAVORITE', recipeId: 'recipe-1' })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidate).not.toHaveBeenCalled()
  })
})
