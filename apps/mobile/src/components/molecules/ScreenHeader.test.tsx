import { render, screen, userEvent } from '@testing-library/react-native'

import { ScreenHeader } from './ScreenHeader'

describe('ScreenHeader', () => {
  it('shows the title as a header with its subtitle', async () => {
    await render(<ScreenHeader title="Plans" subtitle="Your week" />)

    expect(screen.getByRole('header', { name: 'Plans' })).toBeTruthy()
    expect(screen.getByText('Your week')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('goes back from the button beside the title', async () => {
    const onPress = jest.fn()
    await render(
      <ScreenHeader title="Shopping list" back={{ label: 'Back', onPress }} />,
    )

    await userEvent.setup().press(screen.getByRole('button', { name: 'Back' }))

    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('keeps the back button while the title is still loading', async () => {
    await render(<ScreenHeader back={{ label: 'Back', onPress: jest.fn() }} />)

    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
    expect(screen.queryByRole('header')).toBeNull()
  })

  it('blocks going back while the screen is saving', async () => {
    const onPress = jest.fn()
    await render(
      <ScreenHeader
        title="Goal"
        back={{ label: 'Back', onPress, isDisabled: true }}
      />,
    )

    await userEvent.setup().press(screen.getByRole('button', { name: 'Back' }))

    expect(onPress).not.toHaveBeenCalled()
  })
})
