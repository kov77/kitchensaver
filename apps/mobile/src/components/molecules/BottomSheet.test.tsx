import {
  render,
  screen,
  userEvent,
  within,
} from '@testing-library/react-native'
import { Text } from 'react-native'

import { BottomSheet } from './BottomSheet'

function renderSheet() {
  const onClose = jest.fn()
  return {
    onClose,
    ready: render(
      <BottomSheet title="Add food" closeLabel="Close" onClose={onClose}>
        <Text>The form</Text>
      </BottomSheet>,
    ),
  }
}

describe('BottomSheet', () => {
  it('shows a title and its content', async () => {
    await renderSheet().ready

    expect(screen.getByRole('header', { name: 'Add food' })).toBeTruthy()
    expect(screen.getByText('The form')).toBeTruthy()
  })

  it('closes from the close button', async () => {
    const { onClose, ready } = renderSheet()
    await ready

    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('keeps the footer outside the scrolling content', async () => {
    await render(
      <BottomSheet
        title="New dishes"
        closeLabel="Close"
        footer={<Text>Apply</Text>}
        onClose={jest.fn()}
      >
        <Text>A long list</Text>
      </BottomSheet>,
    )

    const content = screen.getByTestId('bottom-sheet-content')
    expect(within(content).getByText('A long list')).toBeTruthy()
    expect(within(content).queryByText('Apply')).toBeNull()
    expect(screen.getByText('Apply')).toBeTruthy()
  })

  it('does not close by itself', async () => {
    const { onClose, ready } = renderSheet()
    await ready

    await userEvent.setup().press(screen.getByText('The form'))

    expect(onClose).not.toHaveBeenCalled()
  })

  it('cannot be closed while its request runs', async () => {
    const onClose = jest.fn()
    await render(
      <BottomSheet
        title="Other dishes"
        closeLabel="Close"
        isBusy
        onClose={onClose}
      >
        <Text>Bean stew</Text>
      </BottomSheet>,
    )

    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }))

    expect(onClose).not.toHaveBeenCalled()
  })
})
