import { act, renderHook } from '@testing-library/react-native'
import { BackHandler } from 'react-native'

import { useLeaveScreen } from './useLeaveScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockCanGoBack = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
  }),
}))

let backSpy: jest.SpyInstance

beforeEach(() => {
  jest.clearAllMocks()
  mockCanGoBack.mockReturnValue(true)
  backSpy = jest.spyOn(BackHandler, 'addEventListener')
})

afterEach(() => {
  backSpy.mockRestore()
})

async function pressHardwareBack() {
  let handled = false
  await act(async () => {
    handled =
      backSpy.mock.calls.at(-1)?.[1]?.({
        type: 'hardwareBackPress',
        timeStamp: 0,
      }) ?? false
  })
  return handled
}

describe('useLeaveScreen', () => {
  it('goes back on the screen button and on hardware Back alike', async () => {
    const { result } = await renderHook(() => useLeaveScreen('/plans'))

    await act(async () => result.current.goBack())
    const handled = await pressHardwareBack()

    expect(handled).toBe(true)
    expect(mockBack).toHaveBeenCalledTimes(2)
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('opens the parent section instead of closing the app without history', async () => {
    mockCanGoBack.mockReturnValue(false)
    await renderHook(() => useLeaveScreen('/plans'))

    await pressHardwareBack()

    expect(mockReplace).toHaveBeenCalledWith('/plans')
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('keeps the screen on hardware Back while it is busy', async () => {
    await renderHook(() => useLeaveScreen('/plans', { isBlocked: true }))

    const handled = await pressHardwareBack()

    expect(handled).toBe(true)
    expect(mockBack).not.toHaveBeenCalled()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('undoes a local step first and leaves only when there is none', async () => {
    let localSteps = 1
    const stepBack = () => {
      if (localSteps === 0) return false
      localSteps -= 1
      return true
    }
    await renderHook(() => useLeaveScreen('/plans', { stepBack }))

    await pressHardwareBack()
    expect(mockBack).not.toHaveBeenCalled()
    await pressHardwareBack()

    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('leaves at once when asked to, even with a local step', async () => {
    const { result } = await renderHook(() =>
      useLeaveScreen('/plans', { stepBack: () => true }),
    )

    await act(async () => result.current.leave())

    expect(mockBack).toHaveBeenCalledTimes(1)
  })
})
