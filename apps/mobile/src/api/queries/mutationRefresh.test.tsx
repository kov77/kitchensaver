import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import { apiResult } from '@/test-utils/apiResult'
import { createTestQueryClient } from '@/test-utils/renderWithQuery'

import { PEOPLE_LIST_QUERY_KEY, PLANS_LIST_QUERY_KEY } from '../constants'
import { getExclusionsKey, getPersonKey, getPlanKey } from '../queryKeys'

import { useAddAllergies } from './useAddAllergies'
import { useAddExclusion } from './useAddExclusion'
import { useCreateOnboarding } from './useCreateOnboarding'
import { useCreatePlan } from './useCreatePlan'
import { useDeleteAllergy } from './useDeleteAllergy'
import { useDeleteExclusion } from './useDeleteExclusion'
import { useReloadPlan } from './useReloadPlan'
import { useRemovePerson } from './useRemovePerson'
import { useSaveGoal } from './useSaveGoal'
import { useSelectMenu } from './useSelectMenu'
import { useSetAllergyStatus } from './useSetAllergyStatus'

jest.mock('@/api/apiClient', () => ({
  apiClient: {
    GET: jest.fn(),
    POST: jest.fn(),
    PUT: jest.fn(),
    PATCH: jest.fn(),
    DELETE: jest.fn(),
  },
}))

const PERSON_ID = 'person-1'
const PLAN_ID = 'plan-1'

const ANSWER = { person: { id: PERSON_ID }, id: PLAN_ID }

type Mutation<Variables> = {
  mutate: (variables: Variables) => void
  isPending: boolean
  isSuccess: boolean
}

function withVariables<Variables>(
  useMutationHook: () => Mutation<Variables>,
  variables: Variables,
) {
  return () => {
    const { mutate, isPending, isSuccess } = useMutationHook()
    return { start: () => mutate(variables), isPending, isSuccess }
  }
}

const CASES = [
  {
    name: 'adding allergies',
    useStartable: withVariables(
      () => useAddAllergies(PERSON_ID),
      [{ allergenCode: 'MILK' as const }],
    ),
  },
  {
    name: 'setting the allergy status',
    useStartable: withVariables(
      () => useSetAllergyStatus(PERSON_ID),
      'NONE' as const,
    ),
  },
  {
    name: 'deleting an allergy',
    useStartable: withVariables(() => useDeleteAllergy(PERSON_ID), 'a-1'),
  },
  {
    name: 'adding an exclusion',
    useStartable: withVariables(() => useAddExclusion(PERSON_ID), 'Kiwi'),
  },
  {
    name: 'deleting an exclusion',
    useStartable: withVariables(() => useDeleteExclusion(PERSON_ID), 'e-1'),
  },
  {
    name: 'removing a person',
    useStartable: withVariables(() => useRemovePerson(PERSON_ID), {
      personId: PERSON_ID,
      name: 'Ann',
      isLastProfile: false,
      plans: [],
    }),
  },
  {
    name: 'creating a person',
    useStartable: withVariables(useCreateOnboarding, {
      idempotencyKey: 'key-1',
      body: {} as never,
    }),
  },
]

const PLAN_WRITES = [
  {
    name: 'creating a plan',
    usesPlanAnswer: false,
    useStartable: withVariables(useCreatePlan, {
      idempotencyKey: 'key-2',
      body: {} as never,
    }),
  },
  {
    name: 'selecting a menu',
    usesPlanAnswer: true,
    useStartable: withVariables(useSelectMenu, {
      planId: PLAN_ID,
      body: { revision: 2, meals: [] },
    }),
  },
]

function setup() {
  const queryClient = createTestQueryClient()
  const refresh: { finish: () => void } = { finish: () => undefined }
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  invalidate.mockReturnValue(
    new Promise<void>((resolve) => {
      refresh.finish = resolve
    }),
  )
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  }
  return { queryClient, invalidate, refresh, wrapper }
}

beforeEach(() => {
  jest.clearAllMocks()
  const answer = apiResult(200, ANSWER)
  jest.mocked(apiClient.GET).mockResolvedValue(answer)
  jest.mocked(apiClient.POST).mockResolvedValue(answer)
  jest.mocked(apiClient.PUT).mockResolvedValue(answer)
  jest.mocked(apiClient.PATCH).mockResolvedValue(answer)
  jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
})

describe('writes that change data on screen', () => {
  it.each(CASES)(
    '$name stays pending until the changed data is fresh',
    async ({ useStartable }) => {
      const { invalidate, refresh, wrapper } = setup()
      const { result } = await renderHook(useStartable, { wrapper })

      result.current.start()

      await waitFor(() => expect(invalidate).toHaveBeenCalled())
      expect(result.current.isPending).toBe(true)
      refresh.finish()
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    },
  )
})

describe('plan writes', () => {
  it.each(PLAN_WRITES)(
    '$name finishes without waiting for the plan list and shows the plan of the answer',
    async ({ useStartable, usesPlanAnswer }) => {
      const { queryClient, invalidate, wrapper } = setup()
      const { result } = await renderHook(useStartable, { wrapper })

      result.current.start()

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: PLANS_LIST_QUERY_KEY,
      })
      expect(queryClient.getQueryData(getPlanKey(PLAN_ID))).toEqual(
        usesPlanAnswer ? ANSWER : undefined,
      )
    },
  )

  it('reading a plan again shows the plan of the answer', async () => {
    const { queryClient, wrapper } = setup()
    const { result } = await renderHook(useReloadPlan, { wrapper })

    result.current.mutate(PLAN_ID)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(getPlanKey(PLAN_ID))).toEqual(ANSWER)
  })
})

describe('saving a goal', () => {
  it('refreshes the person and the people list, not the other sections of the person', async () => {
    const queryClient = createTestQueryClient()
    const sectionKey = getExclusionsKey(PERSON_ID)
    for (const queryKey of [
      getPersonKey(PERSON_ID),
      PEOPLE_LIST_QUERY_KEY,
      sectionKey,
    ]) {
      queryClient.setQueryData(queryKey, {})
    }
    const { result } = await renderHook(() => useSaveGoal(PERSON_ID), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    })

    result.current.mutate({
      mode: 'MANUAL',
      goalType: 'CUSTOM',
      dailyKcal: 2000,
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(
      queryClient.getQueryState(getPersonKey(PERSON_ID))?.isInvalidated,
    ).toBe(true)
    expect(
      queryClient.getQueryState(PEOPLE_LIST_QUERY_KEY)?.isInvalidated,
    ).toBe(true)
    expect(queryClient.getQueryState(sectionKey)?.isInvalidated).toBe(false)
  })
})
