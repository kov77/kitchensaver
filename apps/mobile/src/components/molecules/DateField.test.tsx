import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { Platform, StyleSheet } from 'react-native'

import { colors } from '@/theme/colors'

import { DateField } from './DateField'

const MINIMUM = new Date(1900, 0, 1)
const MAXIMUM = new Date(2013, 10, 18)
const NATIVE_EVENT = { timestamp: 0, utcOffset: 0 }

async function renderField(value: Date | null = null, errorMessage?: string) {
  const onChange = jest.fn()
  await render(
    <DateField
      label="Date of birth"
      placeholder="Select date"
      value={value}
      onChange={onChange}
      minimumDate={MINIMUM}
      maximumDate={MAXIMUM}
      errorMessage={errorMessage}
    />,
  )
  return onChange
}

async function openPicker() {
  await userEvent
    .setup()
    .press(screen.getByRole('button', { name: /Date of birth/ }))
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('DateField', () => {
  it('marks the field and the message in red when there is an error', async () => {
    await renderField(null, 'This field is required.')

    expect(
      StyleSheet.flatten(
        screen.getByRole('button', { name: /Date of birth/ }).props.style,
      ),
    ).toMatchObject({ borderColor: colors.danger })
    expect(
      StyleSheet.flatten(
        screen.getByText('This field is required.').props.style,
      ),
    ).toMatchObject({ color: colors.danger })
  })

  it('keeps the normal border without an error', async () => {
    await renderField()

    expect(
      StyleSheet.flatten(
        screen.getByRole('button', { name: /Date of birth/ }).props.style,
      ),
    ).toMatchObject({ borderColor: colors.border })
  })

  it('shows the placeholder until a date is chosen', async () => {
    await renderField()

    expect(screen.getByText('Select date')).toBeTruthy()
    expect(screen.queryByTestId('date-picker')).toBeNull()
  })

  it('shows the chosen date with a word for the month', async () => {
    await renderField(new Date(2010, 2, 4))

    expect(screen.getByText('Mar 4, 2010')).toBeTruthy()
  })

  it('opens the picker limited to the allowed range', async () => {
    await renderField()

    await openPicker()

    const picker = screen.getByTestId('date-picker')
    expect(picker.props.minimumDate).toBe(MINIMUM)
    expect(picker.props.maximumDate).toBe(MAXIMUM)
  })

  it('draws the picker in the light theme with dark text so it stays readable in dark mode', async () => {
    await renderField()

    await openPicker()

    const picker = screen.getByTestId('date-picker')
    expect(picker.props.themeVariant).toBe('light')
    expect(picker.props.textColor).toBe(colors.text)
  })

  it('reports the date only after Done in the iOS sheet', async () => {
    const onChange = await renderField()
    await openPicker()
    const picked = new Date(2005, 5, 15)

    await fireEvent(
      screen.getByTestId('date-picker'),
      'onChange',
      { type: 'set' },
      picked,
    )
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Done' }))

    expect(onChange).toHaveBeenCalledWith(picked)
    expect(screen.queryByTestId('date-picker')).toBeNull()
  })

  it('waits for the wheel to move before Done can fill an empty field', async () => {
    await renderField()
    await openPicker()

    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled()
    await fireEvent(
      screen.getByTestId('date-picker'),
      'onChange',
      { type: 'set' },
      new Date(2005, 5, 15),
    )
    expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled()
  })

  it('keeps the old date when the iOS sheet is closed', async () => {
    const onChange = await renderField(new Date(2001, 0, 1))
    await openPicker()

    await fireEvent(
      screen.getByTestId('date-picker'),
      'onChange',
      { type: 'set' },
      new Date(2005, 5, 15),
    )
    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText('Jan 1, 2001')).toBeTruthy()
  })

  it('opens the system dialog on Android and reports a set date only', async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    const onChange = await renderField()
    await openPicker()
    const options = jest.mocked(DateTimePickerAndroid.open).mock.lastCall?.[0]
    const picked = new Date(2005, 5, 15)

    options?.onChange?.(
      { type: 'dismissed', nativeEvent: NATIVE_EVENT },
      undefined,
    )
    options?.onChange?.({ type: 'set', nativeEvent: NATIVE_EVENT }, picked)

    expect(options).toMatchObject({
      minimumDate: MINIMUM,
      maximumDate: MAXIMUM,
    })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(picked)
  })

  it('leaves the visible title to its card and still names the field', async () => {
    await render(
      <DateField
        accessibilityLabel="Start date"
        placeholder="Choose a date"
        value={null}
        onChange={jest.fn()}
        minimumDate={MINIMUM}
        maximumDate={MAXIMUM}
      />,
    )

    expect(screen.queryByText('Start date')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Start date: Choose a date' }),
    ).toBeTruthy()
  })
})
