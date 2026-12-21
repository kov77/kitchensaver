import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import type { CreatePlanBody } from '@/api/types'
import { apiResult } from '@/test-utils/apiResult'
import { createTestQueryClient } from '@/test-utils/renderWithQuery'

import { PLANS_LIST_QUERY_KEY } from '../constants'
import { useCreatePlan } from './useCreatePlan'
import { useDiscardDraftPlan } from './useDiscardDraftPlan'
import { useSavePlan } from './useSavePlan'
import { useSelectMenu } from './useSelectMenu'

jest.mock('@/api/apiClient', () => ({
  apiClient: { POST: jest.fn(), PATCH: jest.fn() },
}))

const CREATE_BODY: CreatePlanBody = {
  participantIds: [],
  periodStart: '2026-12-07',
  days: 1,
  timezone: 'Europe/Kyiv',
  mealTypes: ['DINNER'],
  extraPortions: 1,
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
  jest.mocked(apiClient.POST).mockResolvedValue(apiResult(201, {}))
  jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, {}))
})

describe('plan writes refresh the list of plans', () => {
  it('after a plan is created', async () => {
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useCreatePlan(), { wrapper })

    result.current.mutate({ body: CREATE_BODY, idempotencyKey: 'key-1' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_LIST_QUERY_KEY })
  })

  it('after a menu is chosen', async () => {
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useSelectMenu(), { wrapper })

    result.current.mutate({
      planId: 'plan-1',
      body: {
        revision: 1,
        meals: [
          {
            mealDate: '2026-12-07',
            mealType: 'DINNER',
            candidateId: 'candidate-1',
          },
        ],
      },
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_LIST_QUERY_KEY })
  })

  it('after a plan is saved', async () => {
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useSavePlan(), { wrapper })

    result.current.mutate({ planId: 'plan-1', revision: 2 })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_LIST_QUERY_KEY })
  })

  it('after a draft is discarded', async () => {
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useDiscardDraftPlan(), {
      wrapper,
    })

    result.current.mutate({ planId: 'plan-1', revision: 3 })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/plans/{id}/discard', {
      params: { path: { id: 'plan-1' } },
      body: { revision: 3 },
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_LIST_QUERY_KEY })
  })
})
