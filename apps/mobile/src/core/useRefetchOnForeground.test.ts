import { renderHook } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'

import { useRefetchOnForeground } from './useRefetchOnForeground'

const remove = jest.fn()

let emitState: (state: AppStateStatus) => void = () => undefined

beforeEach(() => {
  jest.clearAllMocks()
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, listener) => {
      emitState = listener
      return { remove }
    })
})

describe('useRefetchOnForeground', () => {
  it('refetches when the app becomes active', async () => {
    const refetch = jest.fn()
    await renderHook(() => useRefetchOnForeground(refetch))

    emitState('active')

    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it.each(['background', 'inactive'] as const)(
    'does nothing when the app goes to %s',
    async (state) => {
      const refetch = jest.fn()
      await renderHook(() => useRefetchOnForeground(refetch))

      emitState(state)

      expect(refetch).not.toHaveBeenCalled()
    },
  )

  it('stops listening when the screen is closed', async () => {
    const { unmount } = await renderHook(() =>
      useRefetchOnForeground(jest.fn()),
    )

    await unmount()

    expect(remove).toHaveBeenCalledTimes(1)
  })
})
