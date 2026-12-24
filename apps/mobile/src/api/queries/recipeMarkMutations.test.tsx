import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { createTestQueryClient } from '@/test-utils/renderWithQuery'

import { RECIPE_MARKS_QUERY_KEY } from '../constants'
import {
  getPlanKey,
  getPlanMealKey,
  getPlanMenusKey,
  getPlanReplacementsKey,
  getRecipeMarksKey,
} from '../queryKeys'
import { useClearRecipeMark } from './useClearRecipeMark'
import { useSetRecipeMark } from './useSetRecipeMark'

jest.mock('@/api/apiClient', () => ({
  apiClient: { POST: jest.fn(), DELETE: jest.fn() },
}))

const MEAL_KEY = getPlanMealKey('plan-1', 'meal-1')
const MARKS_KEY = getRecipeMarksKey('FAVORITE')
const UNRELATED_KEYS = [
  getPlanKey('plan-1'),
  getPlanMenusKey('plan-1'),
  getPlanReplacementsKey('plan-1', { revision: 1, targetSlots: [] }),
]

function isInvalidated(
  queryClient: ReturnType<typeof createTestQueryClient>,
  queryKey: readonly unknown[],
) {
  return queryClient.getQueryState(queryKey)?.isInvalidated
}

function setup() {
  const queryClient = createTestQueryClient()
  for (const queryKey of [MEAL_KEY, MARKS_KEY, ...UNRELATED_KEYS]) {
    queryClient.setQueryData(queryKey, {})
  }
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  }
  return { queryClient, invalidate, wrapper }
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('recipe mark mutations', () => {
  it('refresh the marks and the open meal after a mark is set, but not the menus, replacements or plan', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    const { queryClient, invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useSetRecipeMark(), { wrapper })

    result.current.mutate({ mark: 'NOT_FOR_ME', recipeId: 'recipe-1' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: RECIPE_MARKS_QUERY_KEY,
    })
    expect(isInvalidated(queryClient, MEAL_KEY)).toBe(true)
    expect(isInvalidated(queryClient, MARKS_KEY)).toBe(true)
    for (const queryKey of UNRELATED_KEYS) {
      expect(isInvalidated(queryClient, queryKey)).toBe(false)
    }
  })

  it('refresh the marks and the open meal after a mark is cleared, but not the menus, replacements or plan', async () => {
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const { queryClient, wrapper } = setup()
    const { result } = await renderHook(() => useClearRecipeMark(), { wrapper })

    result.current.mutate({ mark: 'FAVORITE', recipeId: 'recipe-1' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(isInvalidated(queryClient, MEAL_KEY)).toBe(true)
    expect(isInvalidated(queryClient, MARKS_KEY)).toBe(true)
    for (const queryKey of UNRELATED_KEYS) {
      expect(isInvalidated(queryClient, queryKey)).toBe(false)
    }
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
