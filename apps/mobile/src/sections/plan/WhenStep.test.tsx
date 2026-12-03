import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'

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

async function renderStep(participantCount: number, initialWhen = INITIAL) {
  const onNext = jest.fn()
  const onBack = jest.fn()
  await render(
    <WhenStep
      participantCount={participantCount}
      initialWhen={initialWhen}
      onNext={onNext}
      onBack={onBack}
    />,
  )
  return { onNext, onBack, user: userEvent.setup() }
}

describe('WhenStep', () => {
  it('shows the step with one dinner for today by default', async () => {
    await renderStep(1)

    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
    expect(
      screen.getByRole('radio', { name: '1 day' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('checkbox', { name: 'Dinner' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('checkbox', { name: 'Lunch' }).props.accessibilityState,
    ).toMatchObject({ checked: false })
  })

  it('submits the chosen days and meals in the order of the day', async () => {
    const { onNext, user } = await renderStep(1)

    await user.press(screen.getByRole('radio', { name: '7 days' }))
    await user.press(screen.getByRole('checkbox', { name: 'Breakfast' }))
    await user.press(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith({
        startDate: TODAY,
        days: '7',
        mealTypes: ['BREAKFAST', 'DINNER'],
        hasExtraPortions: false,
        extraPortions: 1,
      }),
    )
  })

  it('asks for at least one meal', async () => {
    const { onNext, user } = await renderStep(1)

    await user.press(screen.getByRole('checkbox', { name: 'Dinner' }))
    await user.press(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByText('This field is required.')).toBeTruthy()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('shows the number of extra portions only after the toggle', async () => {
    const { onNext, user } = await renderStep(1)
    expect(screen.queryByText('Extra portions')).toBeNull()

    await user.press(
      screen.getByRole('checkbox', { name: 'Cook extra portions' }),
    )
    await user.press(
      screen.getByRole('button', { name: 'More extra portions' }),
    )
    await user.press(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByText('Extra portions')).toBeTruthy()
    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith(
        expect.objectContaining({ hasExtraPortions: true, extraPortions: 2 }),
      ),
    )
  })

  it('needs an extra portion when nobody is selected', async () => {
    const { onNext, user } = await renderStep(0)

    await user.press(screen.getByRole('button', { name: 'Next' }))

    expect(
      await screen.findByText(
        'Pick at least one person or add an extra portion.',
      ),
    ).toBeTruthy()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('accepts only extra portions when nobody is selected', async () => {
    const { onNext, user } = await renderStep(0)

    await user.press(
      screen.getByRole('checkbox', { name: 'Cook extra portions' }),
    )
    await user.press(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith(
        expect.objectContaining({ hasExtraPortions: true, extraPortions: 1 }),
      ),
    )
  })

  it('passes the typed values back when going back', async () => {
    const { onBack, user } = await renderStep(1)

    await user.press(screen.getByRole('radio', { name: '3 days' }))
    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(onBack).toHaveBeenCalledWith(
      expect.objectContaining({ days: '3', startDate: TODAY }),
    )
  })

  it('shows the start date in plain words', async () => {
    await renderStep(1)

    expect(screen.getByText('Start date')).toBeTruthy()
    expect(toIsoDate(TODAY)).toBe('2026-12-03')
    expect(screen.getByText('3 December 2026')).toBeTruthy()
  })

  it('explains that extra portions have no personal calculation', async () => {
    const { user } = await renderStep(1)
    expect(
      screen.queryByText(
        'Plain portions without a personal calorie or macro calculation.',
      ),
    ).toBeNull()

    await user.press(
      screen.getByRole('checkbox', { name: 'Cook extra portions' }),
    )

    expect(
      screen.getByText(
        'Plain portions without a personal calorie or macro calculation.',
      ),
    ).toBeTruthy()
  })
})
