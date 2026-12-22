import { fireEvent, screen, userEvent } from '@testing-library/react-native'

export async function pickDate(fieldName: RegExp, date: Date) {
  const user = userEvent.setup()
  await user.press(screen.getByRole('button', { name: fieldName }))
  await fireEvent(
    screen.getByTestId('date-picker'),
    'onChange',
    { type: 'set' },
    date,
  )
  await user.press(screen.getByRole('button', { name: 'Done' }))
}
