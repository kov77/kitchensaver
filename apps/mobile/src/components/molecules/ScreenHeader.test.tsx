import { render, screen, userEvent } from '@testing-library/react-native'

import { IconButton } from '@/components/atoms/IconButton'

import { ScreenHeader } from './ScreenHeader'

describe('ScreenHeader', () => {
  it('shows the title as a header without any button of its own', async () => {
    await render(<ScreenHeader title="Plans" />)

    expect(screen.getByRole('header', { name: 'Plans' })).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('explains the screen in a sheet from the info button', async () => {
    const user = userEvent.setup()
    await render(<ScreenHeader title="Plans" info="Your meal plans." />)
    expect(screen.queryByText('Your meal plans.')).toBeNull()

    await user.press(screen.getByRole('button', { name: 'About this screen' }))

    expect(screen.getByText('Your meal plans.')).toBeTruthy()
    expect(screen.getAllByRole('header', { name: 'Plans' })).toHaveLength(2)
    await user.press(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText('Your meal plans.')).toBeNull()
  })

  it('shows the actions of the screen beside the title', async () => {
    const onPress = jest.fn()
    await render(
      <ScreenHeader
        title="Shopping list"
        actions={
          <IconButton
            icon="add"
            accessibilityLabel="Add item"
            onPress={onPress}
          />
        }
      />,
    )

    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Add item' }))

    expect(onPress).toHaveBeenCalledTimes(1)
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
