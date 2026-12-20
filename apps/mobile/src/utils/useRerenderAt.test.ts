import { act, renderHook } from '@testing-library/react-native'

import { useRerenderAt } from './useRerenderAt'

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2027-01-01T00:00:00.000Z') })
})

afterEach(() => {
  jest.useRealTimers()
})

function renderCounting(moment: number | undefined) {
  let renders = 0
  const hook = renderHook(() => {
    renders += 1
    useRerenderAt(moment)
  })
  return { hook, getRenders: () => renders }
}

describe('useRerenderAt', () => {
  it('renders again once the moment arrives', async () => {
    const { hook, getRenders } = renderCounting(Date.now() + 60_000)
    await hook
    const rendersBefore = getRenders()

    await act(() => jest.advanceTimersByTime(59_999))
    expect(getRenders()).toBe(rendersBefore)

    await act(() => jest.advanceTimersByTime(1))
    expect(getRenders()).toBe(rendersBefore + 1)
  })

  it('waits for nothing without a moment', async () => {
    const { hook, getRenders } = renderCounting(undefined)
    await hook
    const rendersBefore = getRenders()

    await act(() => jest.advanceTimersByTime(365 * 24 * 60 * 60 * 1000))

    expect(getRenders()).toBe(rendersBefore)
  })
})
