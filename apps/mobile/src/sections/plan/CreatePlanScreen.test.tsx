import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { BackHandler } from 'react-native'

import { apiClient } from '@/api/apiClient'
import type { PersonListItem } from '@/api/types'
import { showToast } from '@/core/toast/toastStore'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'
import { toIsoDate } from '@/utils/dates'

import { CreatePlanScreen } from './CreatePlanScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockCanGoBack = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn() },
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
  }),
}))

jest.mock('@/core/toast/toastStore', () => ({ showToast: jest.fn() }))

jest.mock('@react-native-community/datetimepicker', () => {
  const { View: MockView } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: (props: object) => <MockView testID="date-picker" {...props} />,
  }
})

const MAX: PersonListItem = {
  id: 'person-1',
  name: 'Max',
  age: 34,
  goal: { mode: 'MANUAL', goalType: 'MAINTAIN', dailyKcal: 2100 },
  planReadiness: { ready: true, reasons: [] },
  archivedAt: null,
}

const KCAL_LABEL = 'Calories for this plan (optional)'

const OLGA: PersonListItem = { ...MAX, id: 'person-3', name: 'Olga', age: 41 }

function kcalWarning(personId = 'person-1') {
  return {
    error: {
      code: 'GOAL_KCAL_OUT_OF_RANGE',
      message: 'Technical message',
      requestId: 'request-1',
      details: { personId, dailyKcal: 3500 },
    },
    response: new Response(null, { status: 422 }),
  } as never
}

async function renderScreen(people: PersonListItem[] = [MAX]) {
  jest.mocked(apiClient.GET).mockResolvedValue(apiResult(200, people))
  await renderWithQuery(<CreatePlanScreen />)
  return userEvent.setup()
}

async function goToLastStep(user: ReturnType<typeof userEvent.setup>) {
  await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
  await user.press(screen.getByRole('button', { name: 'Next' }))
  await user.press(await screen.findByRole('button', { name: 'Next' }))
  await screen.findByText('Step 3 of 3')
}

beforeEach(() => {
  jest.clearAllMocks()
  mockCanGoBack.mockReturnValue(true)
})

describe('CreatePlanScreen', () => {
  it('creates the draft from the three steps and goes back', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(201, { id: 'plan-1' }))
    const user = await renderScreen()
    await goToLastStep(user)

    await user.press(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(apiClient.POST).toHaveBeenCalledTimes(1)
    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/plans', {
      body: {
        participantIds: ['person-1'],
        kcalOverrides: [],
        periodStart: toIsoDate(new Date()),
        days: 1,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        mealTypes: ['DINNER'],
        modes: {
          maxCookingMinutes: null,
          budgetTier: null,
          pantryMode: null,
          macroFit: false,
          variety: false,
          prepAhead: false,
        },
        extraPortions: 0,
      },
    })
    expect(showToast).toHaveBeenCalledWith({ message: 'Plan draft saved.' })
  })

  it('opens the people list when there is no history', async () => {
    mockCanGoBack.mockReturnValue(false)
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(201, { id: 'plan-1' }))
    const user = await renderScreen()
    await goToLastStep(user)

    await user.press(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'))
  })

  it('keeps the choices when going back and forth between steps', async () => {
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.type(screen.getByLabelText(KCAL_LABEL), '1800')
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('radio', { name: '3 days' }))

    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(await screen.findByDisplayValue('1800')).toBeTruthy()
    await user.press(screen.getByRole('button', { name: 'Next' }))
    expect(
      (await screen.findByRole('radio', { name: '3 days' })).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('plans only extra portions when nobody is selected', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(201, { id: 'plan-1' }))
    const user = await renderScreen([])
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(
      await screen.findByRole('checkbox', { name: 'Cook extra portions' }),
    )
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Step 3 of 3')

    await user.press(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    expect(apiClient.POST).toHaveBeenCalledWith(
      '/api/v1/plans',
      expect.objectContaining({
        body: expect.objectContaining({
          participantIds: [],
          extraPortions: 1,
        }),
      }),
    )
  })

  it('asks before using calories outside the usual range, then confirms that value', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValueOnce(kcalWarning())
      .mockResolvedValueOnce(apiResult(201, { id: 'plan-1' }))
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.type(screen.getByLabelText(KCAL_LABEL), '3500')
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Save draft' }))

    expect(await screen.findByText('Outside the usual range')).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
    await user.press(screen.getByRole('button', { name: 'Save anyway' }))

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    const [first, second] = jest.mocked(apiClient.POST).mock.calls
    expect(first?.[1]).toMatchObject({
      body: { kcalOverrides: [{ personId: 'person-1', dailyKcal: 3500 }] },
    })
    expect(second?.[1]).toMatchObject({
      body: {
        kcalOverrides: [
          { personId: 'person-1', dailyKcal: 3500, warningConfirmedFor: 3500 },
        ],
      },
    })
  })

  it('does not send the plan again when the warning is declined', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(kcalWarning())
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.type(screen.getByLabelText(KCAL_LABEL), '3500')
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Save draft' }))
    await screen.findByText('Outside the usual range')

    await user.press(screen.getByRole('button', { name: 'Change it' }))

    expect(screen.queryByText('Outside the usual range')).toBeNull()
    expect(apiClient.POST).toHaveBeenCalledTimes(1)
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('shows the reason when the server refuses the person', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiError(422, 'PERSON_NOT_READY'))
    const user = await renderScreen()
    await goToLastStep(user)

    await user.press(screen.getByRole('button', { name: 'Save draft' }))

    expect(
      await screen.findByText(
        'This person is not ready to plan yet. Finish their profile and try again.',
      ),
    ).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('does not send a second request while saving', async () => {
    let finish: (value: unknown) => void = () => {}
    jest.mocked(apiClient.POST).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }) as never,
    )
    const user = await renderScreen()
    await goToLastStep(user)

    await user.press(screen.getByRole('button', { name: 'Save draft' }))
    await user.press(screen.getByRole('button', { name: 'Save draft' }))

    expect(apiClient.POST).toHaveBeenCalledTimes(1)
    finish(apiResult(201, { id: 'plan-1' }))
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
  })

  it('asks for each warned person in turn and confirms only that person', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValueOnce(kcalWarning('person-1'))
      .mockResolvedValueOnce(kcalWarning('person-3'))
      .mockResolvedValueOnce(apiResult(201, { id: 'plan-1' }))
    const user = await renderScreen([MAX, OLGA])
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.press(screen.getByRole('checkbox', { name: /^Olga, 41/ }))
    const [maxField, olgaField] = screen.getAllByLabelText(KCAL_LABEL)
    await user.type(maxField as never, '3500')
    await user.type(olgaField as never, '3600')
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Save draft' }))

    await user.press(await screen.findByRole('button', { name: 'Save anyway' }))
    await user.press(await screen.findByRole('button', { name: 'Save anyway' }))

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    const bodies = jest
      .mocked(apiClient.POST)
      .mock.calls.map((call) => (call[1] as { body: object }).body)
    expect(bodies[0]).toMatchObject({
      kcalOverrides: [
        { personId: 'person-1', dailyKcal: 3500 },
        { personId: 'person-3', dailyKcal: 3600 },
      ],
    })
    expect(bodies[1]).toMatchObject({
      kcalOverrides: [
        { personId: 'person-1', dailyKcal: 3500, warningConfirmedFor: 3500 },
        { personId: 'person-3', dailyKcal: 3600 },
      ],
    })
    expect(bodies[2]).toMatchObject({
      kcalOverrides: [
        { personId: 'person-1', dailyKcal: 3500, warningConfirmedFor: 3500 },
        { personId: 'person-3', dailyKcal: 3600, warningConfirmedFor: 3600 },
      ],
    })
  })
})

describe('CreatePlanScreen going back', () => {
  async function pressHardwareBack() {
    const handlers = jest
      .mocked(BackHandler.addEventListener)
      .mock.calls.map(([, handler]) => handler)
    const handler = handlers.at(-1)
    let handled = false
    await act(async () => {
      handled = handler?.({ type: 'hardwareBackPress', timeStamp: 0 }) ?? false
    })
    return handled
  }

  let backSpy: jest.SpyInstance

  beforeEach(() => {
    backSpy = jest.spyOn(BackHandler, 'addEventListener')
  })

  afterEach(() => {
    backSpy.mockRestore()
  })

  it('leaves the flow on the first step', async () => {
    await renderScreen()
    await screen.findByText('Step 1 of 3')

    expect(await pressHardwareBack()).toBe(false)
  })

  it('goes one step back instead of leaving the flow', async () => {
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Step 2 of 3')

    expect(await pressHardwareBack()).toBe(true)

    expect(await screen.findByText('Step 1 of 3')).toBeTruthy()
    expect(
      screen.getByRole('checkbox', { name: /^Max, 34/ }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('keeps the flow on the last step while the draft is being saved', async () => {
    jest.mocked(apiClient.POST).mockReturnValue(new Promise(() => {}) as never)
    const user = await renderScreen()
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Save draft' }))

    expect(await pressHardwareBack()).toBe(true)
    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByText('Step 3 of 3')).toBeTruthy()
    expect(apiClient.POST).toHaveBeenCalledTimes(1)
  })
})
