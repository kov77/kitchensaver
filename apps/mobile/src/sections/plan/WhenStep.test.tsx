import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import { BackHandler } from 'react-native'

import { toIsoDate } from '@/utils/dates'

import type { WhenDraft } from './types'
import { WhenStep } from './WhenStep'
import { createInitialFlowState } from './utils'

jest.mock('@react-native-community/datetimepicker', () => {
  const { View: MockView } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: (props: object) => <MockView testID="date-picker" {...props} />,
  }
})

const TODAY = new Date(2026, 11, 3)

const INITIAL: WhenDraft = createInitialFlowState(TODAY).draft.when

async function renderStep({
  initialWhen = INITIAL,
  isGenerating = false,
  errorMessage = null,
}: {
  initialWhen?: WhenDraft
  isGenerating?: boolean
  errorMessage?: string | null
} = {}) {
  const onGenerate = jest.fn()
  const onBack = jest.fn()
  await render(
    <WhenStep
      initialWhen={initialWhen}
      isGenerating={isGenerating}
      errorMessage={errorMessage}
      onGenerate={onGenerate}
      onBack={onBack}
    />,
  )
  return { onGenerate, onBack, user: userEvent.setup() }
}

async function pressHardwareBack(backSpy: jest.SpyInstance) {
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

describe('WhenStep', () => {
  it('shows the last step with one dinner for today and no time limit', async () => {
    await renderStep()

    expect(screen.getByText('Step 2 of 2')).toBeTruthy()
    expect(
      screen.getByRole('radio', { name: '1 day' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('checkbox', { name: 'Dinner' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('checkbox', { name: 'Lunch' }).props.accessibilityState,
    ).toMatchObject({ checked: false })
    expect(
      screen.getByRole('radio', { name: 'Any' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('offers only the cooking time and none of the hidden settings', async () => {
    await renderStep()

    expect(screen.getByText('Cooking time per meal')).toBeTruthy()
    expect(
      screen.getByText('The longest one dish may take, waiting time included.'),
    ).toBeTruthy()
    for (const hidden of [
      /Budget/,
      /Use what I have/,
      /Macro fit/,
      /Variety/,
      /Prep ahead/,
    ]) {
      expect(screen.queryByText(hidden)).toBeNull()
    }
  })

  it('generates with the chosen days, meals and cooking time', async () => {
    const { onGenerate, user } = await renderStep()

    await user.press(screen.getByRole('radio', { name: '7 days' }))
    await user.press(screen.getByRole('checkbox', { name: 'Breakfast' }))
    await user.press(screen.getByRole('radio', { name: 'Up to 30 min' }))
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    await waitFor(() =>
      expect(onGenerate).toHaveBeenCalledWith({
        startDate: TODAY,
        days: '7',
        mealTypes: ['BREAKFAST', 'DINNER'],
        cookingTime: '30',
      }),
    )
  })

  it('asks for at least one meal', async () => {
    const { onGenerate, user } = await renderStep()

    await user.press(screen.getByRole('checkbox', { name: 'Dinner' }))
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(await screen.findByText('This field is required.')).toBeTruthy()
    expect(onGenerate).not.toHaveBeenCalled()
  })

  it('opens again with the values it was left with', async () => {
    await renderStep({
      initialWhen: { ...INITIAL, days: '3', cookingTime: '15' },
    })

    expect(
      screen.getByRole('radio', { name: '3 days' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('radio', { name: 'Up to 15 min' }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('passes the typed values back on the Back button and on hardware Back', async () => {
    const backSpy = jest.spyOn(BackHandler, 'addEventListener')
    const { onBack, user } = await renderStep()

    await user.press(screen.getByRole('radio', { name: '3 days' }))
    await user.press(screen.getByRole('radio', { name: 'Up to 45 min' }))
    await user.press(screen.getByRole('button', { name: 'Back' }))
    const handled = await pressHardwareBack(backSpy)

    expect(handled).toBe(true)
    expect(onBack).toHaveBeenCalledTimes(2)
    expect(onBack).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ days: '3', cookingTime: '45' }),
    )
    backSpy.mockRestore()
  })

  it('does not go back while the options are being generated', async () => {
    const backSpy = jest.spyOn(BackHandler, 'addEventListener')
    const { onBack } = await renderStep({ isGenerating: true })

    const handled = await pressHardwareBack(backSpy)

    expect(handled).toBe(true)
    expect(onBack).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: 'Back' }).props.accessibilityState,
    ).toMatchObject({ disabled: true })
    backSpy.mockRestore()
  })

  it('shows why the options could not be generated', async () => {
    await renderStep({ errorMessage: 'The server had a problem.' })

    expect(screen.getByText('The server had a problem.')).toBeTruthy()
  })

  it('shows the start date in plain words', async () => {
    await renderStep()

    expect(screen.getByText('Start date')).toBeTruthy()
    expect(toIsoDate(TODAY)).toBe('2026-12-03')
    expect(screen.getByText('3 December 2026')).toBeTruthy()
  })
})
