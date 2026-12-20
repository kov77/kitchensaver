import { render, screen, userEvent } from '@testing-library/react-native'

import { DatePartsField } from './DatePartsField'

const LABELS = { day: 'Day', month: 'Month', year: 'Year' }

describe('DatePartsField', () => {
  it('shows the three parts in the given order, each with a full name', async () => {
    await render(
      <DatePartsField
        label="Date of birth"
        value={{ day: '', month: '', year: '' }}
        partLabels={LABELS}
        order={['month', 'day', 'year']}
        onChange={jest.fn()}
      />,
    )

    expect(
      screen
        .getAllByLabelText(/^Date of birth, /)
        .map((input) => input.props.accessibilityLabel),
    ).toEqual([
      'Date of birth, Month',
      'Date of birth, Day',
      'Date of birth, Year',
    ])
  })

  it('reports the whole date with the changed part', async () => {
    const onChange = jest.fn()
    await render(
      <DatePartsField
        label="Date of birth"
        value={{ day: '15', month: '5', year: '' }}
        partLabels={LABELS}
        order={['day', 'month', 'year']}
        onChange={onChange}
      />,
    )

    await userEvent
      .setup()
      .type(screen.getByLabelText('Date of birth, Year'), '1')

    expect(onChange).toHaveBeenLastCalledWith({
      day: '15',
      month: '5',
      year: '1',
    })
  })

  it('shows one message for the date', async () => {
    await render(
      <DatePartsField
        label="Date of birth"
        value={{ day: '31', month: '4', year: '1990' }}
        partLabels={LABELS}
        order={['day', 'month', 'year']}
        errorMessage="Enter a real date."
        onChange={jest.fn()}
      />,
    )

    expect(screen.getAllByText('Enter a real date.')).toHaveLength(1)
  })
})
