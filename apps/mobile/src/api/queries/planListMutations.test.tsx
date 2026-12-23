import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import type { CreatePlanBody } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { createTestQueryClient } from '@/test-utils/renderWithQuery'

import { PLANS_LIST_QUERY_KEY } from '../constants'
import { getPlanKey } from '../queryKeys'
import { useDeletePlan } from './useDeletePlan'
import { useCreatePlan } from './useCreatePlan'
import { useSavePlan } from './useSavePlan'
import { useSelectMenu } from './useSelectMenu'

jest.mock('@/api/apiClient', () => ({
  apiClient: { POST: jest.fn(), PATCH: jest.fn(), DELETE: jest.fn() },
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
  return { invalidate, wrapper, queryClient }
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

  it('after a plan is deleted, and forgets the plan', async () => {
    const { invalidate, wrapper, queryClient } = setup()
    queryClient.setQueryData(getPlanKey('plan-1'), { id: 'plan-1' })
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const { result } = await renderHook(() => useDeletePlan(), { wrapper })

    result.current.mutate({ planId: 'plan-1', revision: 3 })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(apiClient.DELETE).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' }, query: { revision: 3 } },
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_LIST_QUERY_KEY })
    expect(queryClient.getQueryData(getPlanKey('plan-1'))).toBeUndefined()
  })

  it('after a delete fails, and keeps the plan', async () => {
    const { invalidate, wrapper, queryClient } = setup()
    queryClient.setQueryData(getPlanKey('plan-1'), { id: 'plan-1' })
    jest
      .mocked(apiClient.DELETE)
      .mockResolvedValue(apiError(409, 'PLAN_REVISION_CONFLICT'))
    const { result } = await renderHook(() => useDeletePlan(), { wrapper })

    result.current.mutate({ planId: 'plan-1', revision: 3 })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_LIST_QUERY_KEY })
    expect(queryClient.getQueryData(getPlanKey('plan-1'))).toEqual({
      id: 'plan-1',
    })
  })
})
