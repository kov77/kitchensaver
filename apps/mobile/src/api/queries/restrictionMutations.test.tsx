import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import { apiResult } from '@/test-utils/apiResult'
import { createTestQueryClient } from '@/test-utils/renderWithQuery'

import { PEOPLE_QUERY_KEY, PLANS_QUERY_KEY } from '../constants'
import { useAddAllergies } from './useAddAllergies'
import { useAddExclusion } from './useAddExclusion'
import { useDeleteAllergy } from './useDeleteAllergy'
import { useDeleteExclusion } from './useDeleteExclusion'
import { useSetAllergyStatus } from './useSetAllergyStatus'

jest.mock('@/api/apiClient', () => ({
  apiClient: { POST: jest.fn(), PUT: jest.fn(), DELETE: jest.fn() },
}))

const PERSON_ID = 'person-1'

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

describe('useAddAllergies', () => {
  it('sends every allergy in one request and refreshes the people and the plans', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(201, []))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useAddAllergies(PERSON_ID), {
      wrapper,
    })

    result.current.mutate([
      { allergenCode: 'MILK' },
      { allergenCode: 'OTHER', customLabel: 'Kiwi' },
    ])

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(apiClient.POST).toHaveBeenCalledTimes(1)
    expect(apiClient.POST).toHaveBeenCalledWith(
      '/api/v1/people/{id}/allergies/batch',
      {
        params: { path: { id: PERSON_ID } },
        body: {
          items: [
            { allergenCode: 'MILK' },
            { allergenCode: 'OTHER', customLabel: 'Kiwi' },
          ],
        },
      },
    )
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PEOPLE_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_QUERY_KEY })
  })

  it('refreshes the plans also after a failure, since the answer may have been lost', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(500))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useAddAllergies(PERSON_ID), {
      wrapper,
    })

    result.current.mutate([{ allergenCode: 'MILK' }])

    await waitFor(() => expect(result.current.isError).toBe(true))
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_QUERY_KEY }),
    )
  })
})

describe('other restriction changes', () => {
  async function expectPlansRefreshed(
    invalidate: ReturnType<typeof setup>['invalidate'],
  ) {
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: PLANS_QUERY_KEY }),
    )
  }

  it('refreshes the plans after an exclusion is added', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(201, {}))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useAddExclusion(PERSON_ID), {
      wrapper,
    })

    result.current.mutate('Mushrooms')

    await expectPlansRefreshed(invalidate)
  })

  it('refreshes the plans after an exclusion is removed', async () => {
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useDeleteExclusion(PERSON_ID), {
      wrapper,
    })

    result.current.mutate('exclusion-1')

    await expectPlansRefreshed(invalidate)
  })

  it('refreshes the plans after an allergy is removed', async () => {
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useDeleteAllergy(PERSON_ID), {
      wrapper,
    })

    result.current.mutate('allergy-1')

    await expectPlansRefreshed(invalidate)
  })

  it('refreshes the plans after the allergy question is answered', async () => {
    jest.mocked(apiClient.PUT).mockResolvedValue(apiResult(200, {}))
    const { invalidate, wrapper } = setup()
    const { result } = await renderHook(() => useSetAllergyStatus(PERSON_ID), {
      wrapper,
    })

    result.current.mutate('NONE')

    await expectPlansRefreshed(invalidate)
  })
})
