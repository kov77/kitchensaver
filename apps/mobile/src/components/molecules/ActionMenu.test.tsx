import { render, screen, userEvent } from '@testing-library/react-native'

import { ActionMenu } from './ActionMenu'

function renderMenu(isDisabled = false) {
  const onSwap = jest.fn()
  const onKeep = jest.fn()
  const ready = render(
    <ActionMenu
      accessibilityLabel="More for Soup"
      items={[
        { key: 'swap', label: 'Other dishes', icon: 'swap', onPress: onSwap },
        {
          key: 'keep',
          label: 'Keep when replacing',
          icon: 'locked',
          isDisabled,
          onPress: onKeep,
        },
      ]}
    />,
  )
  return { onSwap, onKeep, ready }
}

describe('ActionMenu', () => {
  it('shows its actions only after the three dots are pressed', async () => {
    const { ready } = renderMenu()
    await ready

    expect(screen.queryByRole('menuitem')).toBeNull()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'More for Soup' }))

    expect(screen.getAllByRole('menuitem')).toHaveLength(2)
  })

  it('runs the chosen action and closes', async () => {
    const { onSwap, ready } = renderMenu()
    await ready
    const user = userEvent.setup()

    await user.press(screen.getByRole('button', { name: 'More for Soup' }))
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))

    expect(onSwap).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menuitem')).toBeNull()
  })

  it('ignores a disabled action', async () => {
    const { onKeep, ready } = renderMenu(true)
    await ready
    const user = userEvent.setup()

    await user.press(screen.getByRole('button', { name: 'More for Soup' }))
    const keep = screen.getByRole('menuitem', { name: 'Keep when replacing' })
    await user.press(keep)

    expect(onKeep).not.toHaveBeenCalled()
    expect(keep).toBeDisabled()
  })
})
