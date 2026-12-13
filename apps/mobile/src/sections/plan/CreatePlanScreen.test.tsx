import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { randomUUID } from 'expo-crypto'
import { BackHandler } from 'react-native'

import { apiClient } from '@/api/apiClient'
import type { PersonListItem, PlanCandidate } from '@/api/types'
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
  apiClient: { GET: jest.fn(), POST: jest.fn(), PATCH: jest.fn() },
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
  }),
}))

jest.mock('@/core/toast/toastStore', () => ({ showToast: jest.fn() }))

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }))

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

const CREATED_PLAN = { id: 'plan-1', revision: 1 }

const CANDIDATE: PlanCandidate = {
  candidateId: 'recipe-version-1',
  recipe: {
    recipeVersionId: 'recipe-version-1',
    slug: 'lemon-chicken',
    version: 1,
    title: 'Lemon chicken',
    cuisine: 'Mediterranean',
    totalMinutes: 30,
  },
  servingsNeeded: 1,
  extraPortions: 0,
  portions: [
    {
      personId: 'person-1',
      name: 'Max',
      factor: 1,
      kcal: 700,
      targetKcal: 700,
      deviationRatio: 0,
      bound: null,
      verdict: 'NO_KNOWN_CONFLICT',
      badge: {
        allergens: ['MILK'],
        mayContainAllergens: [],
        possibleAllergens: [],
        unverifiedIngredientIds: [],
      },
    },
  ],
  warnings: [],
}

const SECOND_CANDIDATE: PlanCandidate = {
  ...CANDIDATE,
  candidateId: 'recipe-version-2',
  recipe: {
    ...CANDIDATE.recipe,
    recipeVersionId: 'recipe-version-2',
    title: 'Bean stew',
  },
}

function candidatesResult(
  candidates: PlanCandidate[],
  excluded: object[] = [],
) {
  return apiResult(200, {
    mealDate: toIsoDate(new Date()),
    mealType: 'DINNER',
    candidates,
    consideredCount: candidates.length,
    excluded,
  })
}

const getCandidates = jest.fn()
const getPlan = jest.fn()

async function renderScreen(people: PersonListItem[] = [MAX]) {
  getCandidates.mockResolvedValue(
    candidatesResult([CANDIDATE, SECOND_CANDIDATE]),
  )
  jest.mocked(apiClient.GET).mockImplementation(((path: string) => {
    if (path === '/api/v1/people')
      return Promise.resolve(apiResult(200, people))
    if (path === '/api/v1/plans/{id}/candidates') return getCandidates(path)
    return getPlan(path)
  }) as never)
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
  let keyCounter = 0
  jest
    .mocked(randomUUID)
    .mockImplementation(() => `key-${++keyCounter}-0000000000000000`)
  mockCanGoBack.mockReturnValue(true)
  jest.mocked(apiClient.POST).mockResolvedValue(apiResult(201, CREATED_PLAN))
})

function createKeys() {
  return jest
    .mocked(apiClient.POST)
    .mock.calls.filter((call) => call[0] === '/api/v1/plans')
    .map((call) => {
      const options = call[1] as {
        params: { header: Record<string, string> }
      }
      return options.params.header['Idempotency-Key']
    })
}

describe('CreatePlanScreen', () => {
  it('creates the draft from the three steps and shows the options', async () => {
    const user = await renderScreen()
    await goToLastStep(user)

    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(await screen.findByText('Choose a meal')).toBeTruthy()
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
      params: { header: { 'Idempotency-Key': expect.any(String) } },
    })
    expect(getCandidates).toHaveBeenCalledTimes(1)
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/candidates',
      {
        params: {
          path: { id: 'plan-1' },
          query: { mealDate: toIsoDate(new Date()), mealType: 'DINNER' },
        },
      },
    )
    expect(showToast).not.toHaveBeenCalled()
    expect(mockBack).not.toHaveBeenCalled()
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
    const user = await renderScreen([])
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(
      await screen.findByRole('checkbox', { name: 'Cook extra portions' }),
    )
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Step 3 of 3')

    await user.press(screen.getByRole('button', { name: 'Generate options' }))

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
      .mockResolvedValueOnce(apiResult(201, CREATED_PLAN))
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.type(screen.getByLabelText(KCAL_LABEL), '3500')
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )

    expect(await screen.findByText('Outside the usual range')).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
    await user.press(screen.getByRole('button', { name: 'Save anyway' }))

    expect(await screen.findByText('Choose a meal')).toBeTruthy()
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
    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )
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

    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(
      await screen.findByText(
        'This person is not ready to plan yet. Finish their profile and try again.',
      ),
    ).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('sends the same key again when the same request is retried after a failure', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValueOnce(apiError(500, 'INTERNAL_ERROR'))
      .mockResolvedValueOnce(apiResult(201, CREATED_PLAN))
    const user = await renderScreen()
    await goToLastStep(user)

    await user.press(screen.getByRole('button', { name: 'Generate options' }))
    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )

    expect(await screen.findByText('Choose a meal')).toBeTruthy()
    const [first, second] = createKeys()
    expect(first).toEqual(expect.any(String))
    expect(second).toBe(first)
  })

  it('sends a new key when the request changes after a calorie confirmation', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValueOnce(kcalWarning())
      .mockResolvedValueOnce(apiResult(201, CREATED_PLAN))
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.type(screen.getByLabelText(KCAL_LABEL), '3500')
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )

    await user.press(await screen.findByRole('button', { name: 'Save anyway' }))

    expect(await screen.findByText('Choose a meal')).toBeTruthy()
    const [first, second] = createKeys()
    expect(second).not.toBe(first)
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

    await user.press(screen.getByRole('button', { name: 'Generate options' }))
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(apiClient.POST).toHaveBeenCalledTimes(1)
    finish(apiResult(201, CREATED_PLAN))
    expect(await screen.findByText('Choose a meal')).toBeTruthy()
  })

  it('asks for each warned person in turn and confirms only that person', async () => {
    jest
      .mocked(apiClient.POST)
      .mockResolvedValueOnce(kcalWarning('person-1'))
      .mockResolvedValueOnce(kcalWarning('person-3'))
      .mockResolvedValueOnce(apiResult(201, CREATED_PLAN))
    const user = await renderScreen([MAX, OLGA])
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.press(screen.getByRole('checkbox', { name: /^Olga, 41/ }))
    const [maxField, olgaField] = screen.getAllByLabelText(KCAL_LABEL)
    await user.type(maxField as never, '3500')
    await user.type(olgaField as never, '3600')
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('button', { name: 'Next' }))
    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )

    await user.press(await screen.findByRole('button', { name: 'Save anyway' }))
    await user.press(await screen.findByRole('button', { name: 'Save anyway' }))

    expect(await screen.findByText('Choose a meal')).toBeTruthy()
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
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(await pressHardwareBack()).toBe(true)
    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByText('Step 3 of 3')).toBeTruthy()
    expect(apiClient.POST).toHaveBeenCalledTimes(1)
  })
})

describe('CreatePlanScreen options', () => {
  const SLOT = { mealDate: toIsoDate(new Date()), mealType: 'DINNER' }
  const SELECT_PATH = '/api/v1/plans/{id}/select-candidate'
  const ARCHIVE_PATH = '/api/v1/plans/{id}/archive'
  const COOK_ROUTE = {
    pathname: '/cook/[planId]/[mealId]',
    params: { planId: 'plan-1', mealId: 'meal-1' },
  }

  function savedPlan(revision: number) {
    return { id: 'plan-1', revision, meals: [{ id: 'meal-1', ...SLOT }] }
  }

  function postedPaths() {
    return jest.mocked(apiClient.POST).mock.calls.map((call) => String(call[0]))
  }

  function routePost(handlers: Record<string, jest.Mock>) {
    jest.mocked(apiClient.POST).mockImplementation(((path: string) => {
      const handler = handlers[path]
      return handler ? handler() : Promise.resolve(apiResult(201, CREATED_PLAN))
    }) as never)
  }

  async function reachOptions() {
    const user = await renderScreen()
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Generate options' }))
    await screen.findByText('Choose a meal')
    return user
  }

  it('shows each option with its portions and the allergen note', async () => {
    await reachOptions()

    expect(await screen.findByText('Lemon chicken')).toBeTruthy()
    expect(screen.getByText('Bean stew')).toBeTruthy()
    expect(
      screen.getAllByText('Max: 1× portion, 700 of 700 kcal'),
    ).toHaveLength(2)
    expect(screen.getAllByText('Contains: Milk')).toHaveLength(2)
    expect(
      screen.getByText(
        'No known conflict with the profiles. This is not a guarantee, always check the labels.',
      ),
    ).toBeTruthy()
  })

  it('keeps Save plan off until an option is chosen', async () => {
    const user = await reachOptions()
    await screen.findByText('Lemon chicken')

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    expect(postedPaths()).toEqual(['/api/v1/plans'])
    await user.press(screen.getByRole('radio', { name: /^Lemon chicken/ }))
    expect(
      screen.getByRole('radio', { name: /^Lemon chicken/ }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('selects the meal, marks the plan saved and leaves', async () => {
    const select = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Bean stew/ }))

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(COOK_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(apiClient.POST).toHaveBeenCalledWith(SELECT_PATH, {
      params: { path: { id: 'plan-1' } },
      body: { revision: 1, ...SLOT, candidateId: 'recipe-version-2' },
    })
    expect(apiClient.PATCH).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' } },
      body: { revision: 2, status: 'SAVED' },
    })
    expect(showToast).toHaveBeenCalledWith({ message: 'Plan saved.' })
  })

  it('opens the saved meal even when there is no history', async () => {
    mockCanGoBack.mockReturnValue(false)
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 })),
    })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Bean stew/ }))

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(COOK_ROUTE))
  })

  it('does not create a second draft when saving is retried', async () => {
    const select = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest
      .mocked(apiClient.PATCH)
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
      .mockResolvedValueOnce(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeTruthy()

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(COOK_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(
      postedPaths().filter((path) => path === '/api/v1/plans'),
    ).toHaveLength(1)
    expect(select).toHaveBeenCalledTimes(1)
    expect(jest.mocked(apiClient.PATCH).mock.calls[0]?.[1]).toMatchObject({
      body: { revision: 2, status: 'SAVED' },
    })
    expect(jest.mocked(apiClient.PATCH).mock.calls[1]?.[1]).toMatchObject({
      body: { revision: 2, status: 'SAVED' },
    })
  })

  it('selects again when another option is chosen after a failed save', async () => {
    const select = jest
      .fn()
      .mockResolvedValueOnce(apiResult(200, { id: 'plan-1', revision: 2 }))
      .mockResolvedValueOnce(apiResult(200, { id: 'plan-1', revision: 3 }))
    routePost({ [SELECT_PATH]: select })
    jest
      .mocked(apiClient.PATCH)
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
      .mockResolvedValueOnce(apiResult(200, savedPlan(4)))
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await screen.findByText('The server had a problem. Please try again.')

    await user.press(screen.getByRole('radio', { name: /^Bean stew/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(COOK_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(select).toHaveBeenCalledTimes(2)
    expect(jest.mocked(apiClient.POST).mock.calls[2]?.[1]).toMatchObject({
      body: { revision: 2, candidateId: 'recipe-version-2' },
    })
    expect(jest.mocked(apiClient.PATCH).mock.calls[1]?.[1]).toMatchObject({
      body: { revision: 3, status: 'SAVED' },
    })
  })

  it('finishes instead of archiving when the plan was already saved', async () => {
    const archive = jest.fn()
    routePost({ [ARCHIVE_PATH]: archive })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 4, status: 'SAVED' }),
    )
    const user = await reachOptions()

    await user.press(screen.getByRole('button', { name: 'Change settings' }))

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(archive).not.toHaveBeenCalled()
  })

  it('finishes after a conflict when the reloaded plan is already saved', async () => {
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiError(409, 'PLAN_REVISION_CONFLICT')),
    })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 5, status: 'SAVED' }),
    )
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await user.press(
      await screen.findByRole('button', { name: 'Reload options' }),
    )

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
  })

  it('reloads the plan after a revision conflict and saves with the new revision', async () => {
    const select = jest
      .fn()
      .mockResolvedValueOnce(apiError(409, 'PLAN_REVISION_CONFLICT'))
      .mockResolvedValueOnce(apiResult(200, { id: 'plan-1', revision: 6 }))
    routePost({ [SELECT_PATH]: select })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 5, status: 'DRAFT' }),
    )
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(7)))
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    expect(
      await screen.findByText(
        'This plan was changed elsewhere. Reload the options and try again.',
      ),
    ).toBeTruthy()

    await user.press(screen.getByRole('button', { name: 'Reload options' }))

    await waitFor(() => expect(getCandidates).toHaveBeenCalledTimes(2))
    expect(
      screen.queryByText(
        'This plan was changed elsewhere. Reload the options and try again.',
      ),
    ).toBeNull()
    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(COOK_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(select.mock.calls).toHaveLength(2)
    expect(jest.mocked(apiClient.POST).mock.calls[2]?.[1]).toMatchObject({
      body: { revision: 5 },
    })
  })

  it('explains an empty result without offering to relax allergies', async () => {
    const user = await renderScreen()
    getCandidates.mockResolvedValue(
      candidatesResult([], [{ reason: 'TOO_SLOW', count: 3 }]),
    )
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(
      await screen.findByText('No meal fits everyone for this slot.'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Some meals take longer than your cooking time limit. A longer limit may help.',
      ),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Try other settings. Allergies and never-include items are never relaxed.',
      ),
    ).toBeTruthy()
  })

  it('retries loading the options without creating another draft', async () => {
    const user = await renderScreen()
    getCandidates
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
      .mockResolvedValueOnce(candidatesResult([CANDIDATE]))
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Generate options' }))
    await screen.findByText('Could not load the options.')

    await user.press(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Lemon chicken')).toBeTruthy()
    expect(postedPaths()).toEqual(['/api/v1/plans'])
  })

  it('archives the draft when the settings are changed and creates a new one next time', async () => {
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 1, status: 'DRAFT' }),
    )
    const archive = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    const create = jest
      .fn()
      .mockResolvedValueOnce(apiResult(201, CREATED_PLAN))
      .mockResolvedValueOnce(apiResult(201, { id: 'plan-2', revision: 1 }))
    routePost({ '/api/v1/plans': create, [ARCHIVE_PATH]: archive })
    const user = await reachOptions()

    await user.press(screen.getByRole('button', { name: 'Change settings' }))

    expect(await screen.findByText('Step 3 of 3')).toBeTruthy()
    expect(archive).toHaveBeenCalledTimes(1)
    expect(apiClient.POST).toHaveBeenCalledWith(ARCHIVE_PATH, {
      params: { path: { id: 'plan-1' } },
    })
    await user.press(screen.getByRole('button', { name: 'Generate options' }))
    await screen.findByText('Choose a meal')
    expect(create).toHaveBeenCalledTimes(2)
    expect(apiClient.GET).toHaveBeenLastCalledWith(
      '/api/v1/plans/{id}/candidates',
      expect.objectContaining({
        params: expect.objectContaining({ path: { id: 'plan-2' } }),
      }),
    )
  })

  it('stays on the options when the draft cannot be archived', async () => {
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 1, status: 'DRAFT' }),
    )
    routePost({
      [ARCHIVE_PATH]: jest.fn().mockResolvedValue(apiError(500, 'INTERNAL')),
    })
    const user = await reachOptions()

    await user.press(screen.getByRole('button', { name: 'Change settings' }))

    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeTruthy()
    expect(screen.getByText('Choose a meal')).toBeTruthy()
    expect(screen.queryByText('Step 3 of 3')).toBeNull()
  })

  it('archives the draft on the hardware Back button of the options', async () => {
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 1, status: 'DRAFT' }),
    )
    const backSpy = jest.spyOn(BackHandler, 'addEventListener')
    const archive = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [ARCHIVE_PATH]: archive })
    await reachOptions()
    const handler = backSpy.mock.calls.at(-1)?.[1]

    await act(async () => {
      handler?.({ type: 'hardwareBackPress', timeStamp: 0 })
    })

    expect(await screen.findByText('Step 3 of 3')).toBeTruthy()
    expect(archive).toHaveBeenCalledTimes(1)
    backSpy.mockRestore()
  })

  it('ignores hardware Back while the meal is being saved', async () => {
    const backSpy = jest.spyOn(BackHandler, 'addEventListener')
    routePost({ [SELECT_PATH]: jest.fn(() => new Promise(() => undefined)) })
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    const handler = backSpy.mock.calls.at(-1)?.[1]
    let handled = false

    await act(async () => {
      handled = handler?.({ type: 'hardwareBackPress', timeStamp: 0 }) ?? false
    })

    expect(handled).toBe(true)
    expect(getPlan).not.toHaveBeenCalled()
    expect(postedPaths()).not.toContain(ARCHIVE_PATH)
    backSpy.mockRestore()
  })

  it('goes back to the settings without a saved message when the plan was archived elsewhere', async () => {
    const archive = jest.fn()
    routePost({ [ARCHIVE_PATH]: archive })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 4, status: 'ARCHIVED' }),
    )
    const user = await reachOptions()

    await user.press(screen.getByRole('button', { name: 'Change settings' }))

    expect(await screen.findByText('Step 3 of 3')).toBeTruthy()
    expect(archive).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('goes back to the settings after a conflict when the reloaded plan is archived', async () => {
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiError(409, 'PLAN_REVISION_CONFLICT')),
    })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 5, status: 'ARCHIVED' }),
    )
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await user.press(
      await screen.findByRole('button', { name: 'Reload options' }),
    )

    expect(await screen.findByText('Step 3 of 3')).toBeTruthy()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('clears the leave error when saving starts', async () => {
    routePost({
      [ARCHIVE_PATH]: jest.fn().mockResolvedValue(apiError(500, 'INTERNAL')),
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 })),
    })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 1, status: 'DRAFT' }),
    )
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(screen.getByRole('button', { name: 'Change settings' }))
    await screen.findByText('The server had a problem. Please try again.')

    await user.press(
      await screen.findByRole('radio', { name: /^Lemon chicken/ }),
    )
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(COOK_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(
      screen.queryByText('The server had a problem. Please try again.'),
    ).toBeNull()
  })
})
