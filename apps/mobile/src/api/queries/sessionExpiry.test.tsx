import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { apiClient } from '@/api/apiClient'
import { queryClient } from '@/core/queryClient'
import { apiResult } from '@/test-utils/apiResult'

import { useCreateOnboarding } from './useCreateOnboarding'
import { useRecordConsents } from './useRecordConsents'

const mockSignOut = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { POST: jest.fn() },
}))

jest.mock('@/core/auth/supabase', () => ({
  supabase: {
    auth: {
      signOut: (...args: unknown[]) => mockSignOut(...args),
    },
  },
}))

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(apiClient.POST).mockResolvedValue(apiResult(401))
})

afterEach(() => {
  queryClient.clear()
})

describe('writes that refresh after a failure', () => {
  it('still sign out when recording consents meets an expired session', async () => {
    const { result } = await renderHook(useRecordConsents, { wrapper })

    result.current.mutate({} as never)

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('still sign out when creating a person meets an expired session', async () => {
    const { result } = await renderHook(useCreateOnboarding, { wrapper })

    result.current.mutate({ idempotencyKey: 'key-1', body: {} as never })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})
