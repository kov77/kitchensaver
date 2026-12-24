import { render, screen, userEvent } from '@testing-library/react-native'

import { AccountScreen } from './AccountScreen'

const mockPush = jest.fn()
const mockSignOut = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}))

jest.mock('@/core/auth/SessionProvider', () => ({
  useSession: () => ({ signOut: mockSignOut }),
}))

beforeEach(() => {
  jest.clearAllMocks()
})

describe('AccountScreen', () => {
  it('opens the saved labels', async () => {
    await render(<AccountScreen />)

    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Saved labels' }))

    expect(mockPush).toHaveBeenCalledWith('/saved-labels')
  })

  it('signs out', async () => {
    await render(<AccountScreen />)

    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Log out' }))

    expect(mockSignOut).toHaveBeenCalledTimes(1)
  })
})
