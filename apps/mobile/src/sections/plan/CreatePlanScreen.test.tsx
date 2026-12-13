import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { randomUUID } from 'expo-crypto'
import { BackHandler } from 'react-native'

import { apiClient } from '@/api/apiClient'
import type {
  MenuPool,
  MenuRecipe,
  MenuSlot,
  MenuVariant,
  PersonListItem,
} from '@/api/types'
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

const MENU_DATE = toIsoDate(new Date())

const LEMON_CHICKEN: MenuRecipe = {
  recipeVersionId: 'recipe-version-1',
  slug: 'lemon-chicken',
  version: 1,
  title: 'Lemon chicken',
  cuisine: 'Mediterranean',
  totalMinutes: 30,
}

const BEAN_STEW: MenuRecipe = {
  ...LEMON_CHICKEN,
  recipeVersionId: 'recipe-version-2',
  slug: 'bean-stew',
  title: 'Bean stew',
}

function filledSlot(
  recipe: MenuRecipe,
  mealType: MenuSlot['mealType'] = 'DINNER',
  mealDate = MENU_DATE,
): MenuSlot {
  return {
    mealDate,
    mealType,
    status: 'FILLED',
    locked: false,
    candidateId: recipe.recipeVersionId,
    servingsNeeded: 1,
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
}

function unfilledSlot(
  mealType: MenuSlot['mealType'],
  mealDate = MENU_DATE,
): MenuSlot {
  return {
    mealDate,
    mealType,
    status: 'UNFILLED',
    reason: 'NO_ELIGIBLE_RECIPE',
  }
}

const BALANCED_MENU: MenuVariant = {
  emphasis: 'BALANCED',
  slots: [filledSlot(LEMON_CHICKEN)],
  warnings: [],
}

const VARIETY_MENU: MenuVariant = {
  emphasis: 'VARIETY',
  slots: [filledSlot(BEAN_STEW)],
  warnings: [],
}

function menusResult(
  variants: MenuVariant[],
  pools: MenuPool[] = [],
  revision = 1,
) {
  return apiResult(200, {
    revision,
    variants,
    recipes: [LEMON_CHICKEN, BEAN_STEW],
    pools,
  })
}

const getMenus = jest.fn()
const getPlan = jest.fn()

async function renderScreen(people: PersonListItem[] = [MAX]) {
  getMenus.mockResolvedValue(menusResult([BALANCED_MENU, VARIETY_MENU]))
  jest.mocked(apiClient.GET).mockImplementation(((path: string) => {
    if (path === '/api/v1/people')
      return Promise.resolve(apiResult(200, people))
    if (path === '/api/v1/plans/{id}/menus') return getMenus(path)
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

    expect(await screen.findByText('Choose a menu')).toBeTruthy()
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
    expect(getMenus).toHaveBeenCalledTimes(1)
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans/{id}/menus', {
      params: { path: { id: 'plan-1' } },
    })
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

    expect(await screen.findByText('Choose a menu')).toBeTruthy()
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

    expect(await screen.findByText('Choose a menu')).toBeTruthy()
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

    expect(await screen.findByText('Choose a menu')).toBeTruthy()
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
    expect(await screen.findByText('Choose a menu')).toBeTruthy()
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

    expect(await screen.findByText('Choose a menu')).toBeTruthy()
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
  const SELECT_PATH = '/api/v1/plans/{id}/select-menu'
  const ARCHIVE_PATH = '/api/v1/plans/{id}/archive'
  const PLAN_ROUTE = {
    pathname: '/plan/[planId]',
    params: { planId: 'plan-1' },
  }
  const DINNER_SELECTION = (candidateId: string) => ({
    mealDate: MENU_DATE,
    mealType: 'DINNER',
    candidateId,
  })

  function savedPlan(revision: number) {
    return { id: 'plan-1', revision, status: 'SAVED' }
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

  async function reachOptions(variants?: MenuVariant[]) {
    const user = await renderScreen()
    if (variants) getMenus.mockResolvedValue(menusResult(variants))
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Generate options' }))
    await screen.findByText('Choose a menu')
    return user
  }

  it('shows each menu with its meals and the allergen note', async () => {
    await reachOptions()

    expect(await screen.findByText('Lemon chicken')).toBeTruthy()
    expect(screen.getByText('Bean stew')).toBeTruthy()
    expect(screen.getByText('Balanced')).toBeTruthy()
    expect(screen.getByText('More variety')).toBeTruthy()
    expect(screen.getAllByText('1 of 1 meals')).toHaveLength(2)
    expect(screen.getAllByText('Mediterranean · 30 min')).toHaveLength(2)
    expect(screen.getAllByText('Contains: Milk')).toHaveLength(2)
    expect(
      screen.getByText(
        'No known conflict with the profiles. This is not a guarantee, always check the labels.',
      ),
    ).toBeTruthy()
  })

  it('keeps Save plan off until a menu is chosen', async () => {
    const user = await reachOptions()
    await screen.findByText('Lemon chicken')

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    expect(postedPaths()).toEqual(['/api/v1/plans'])
    await user.press(screen.getByRole('radio', { name: /^Balanced/ }))
    expect(
      screen.getByRole('radio', { name: /^Balanced/ }).props.accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('shows a plan of several days day by day and says when a recipe repeats', async () => {
    const nextDate = toIsoDate(new Date(Date.now() + 24 * 60 * 60 * 1000))
    await reachOptions([
      {
        emphasis: 'REUSE',
        slots: [
          filledSlot(LEMON_CHICKEN),
          filledSlot(LEMON_CHICKEN, 'DINNER', nextDate),
        ],
        warnings: [
          {
            code: 'REPEATED_RECIPE',
            recipeId: 'recipe-version-1',
            slots: [
              { mealDate: MENU_DATE, mealType: 'DINNER' },
              { mealDate: nextDate, mealType: 'DINNER' },
            ],
          },
        ],
      },
    ])

    expect(await screen.findByText('Fewer dishes to cook')).toBeTruthy()
    expect(screen.getByText('2 of 2 meals')).toBeTruthy()
    expect(screen.getAllByText('Lemon chicken')).toHaveLength(2)
    expect(screen.getAllByRole('header')).toHaveLength(3)
    expect(screen.getByText('Lemon chicken comes up 2 times.')).toBeTruthy()
  })

  it('shows a meal that has no recipe and saves only the meals that have one', async () => {
    const select = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions([
      {
        emphasis: 'BALANCED',
        slots: [filledSlot(LEMON_CHICKEN, 'LUNCH'), unfilledSlot('DINNER')],
        warnings: [],
      },
    ])

    expect(await screen.findByText('1 of 2 meals')).toBeTruthy()
    expect(screen.getByText('No recipe fits this meal.')).toBeTruthy()
    expect(
      screen.getByText(
        'Meals without a fitting recipe stay empty. Allergies and never-include items are never relaxed.',
      ),
    ).toBeTruthy()
    await user.press(screen.getByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(apiClient.POST).toHaveBeenCalledWith(SELECT_PATH, {
      params: { path: { id: 'plan-1' } },
      body: {
        revision: 1,
        meals: [
          {
            mealDate: MENU_DATE,
            mealType: 'LUNCH',
            candidateId: 'recipe-version-1',
          },
        ],
      },
    })
  })

  it('does not save a menu that has no meal at all', async () => {
    const user = await reachOptions([
      { emphasis: 'BALANCED', slots: [unfilledSlot('DINNER')], warnings: [] },
    ])
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    expect(postedPaths()).toEqual(['/api/v1/plans'])
  })

  it('names the dishes of a menu for a screen reader', async () => {
    await reachOptions()

    expect(
      await screen.findByRole('radio', {
        name: 'Balanced. 1 of 1 meals. Lemon chicken',
      }),
    ).toBeTruthy()
  })

  it('shows the warnings of a meal', async () => {
    const warned = filledSlot(LEMON_CHICKEN)
    if (warned.status !== 'FILLED') throw new Error('expected a filled slot')
    await reachOptions([
      {
        emphasis: 'BALANCED',
        slots: [
          {
            ...warned,
            warnings: [{ code: 'PORTION_BOUNDED', personId: 'person-1' }],
          },
        ],
        warnings: [],
      },
    ])

    expect(
      await screen.findByText(
        'Max’s portion is limited to the allowed range, so the calories differ from the goal.',
      ),
    ).toBeTruthy()
  })

  it('does not save a menu while a meal stored in the plan no longer fits', async () => {
    const user = await reachOptions([
      {
        emphasis: 'BALANCED',
        slots: [
          filledSlot(LEMON_CHICKEN, 'LUNCH'),
          {
            mealDate: MENU_DATE,
            mealType: 'DINNER',
            status: 'UNFILLED',
            reason: 'LOCKED_RECIPE_NOT_ELIGIBLE',
          },
        ],
        warnings: [],
      },
    ])
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))

    expect(
      screen.getByText('The meal already in the plan no longer fits.'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'A meal stored in this plan no longer fits. Change settings to start the plan again.',
      ),
    ).toBeTruthy()
    expect(
      screen.queryByText(/^Meals without a fitting recipe stay empty/),
    ).toBeNull()
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    expect(postedPaths()).toEqual(['/api/v1/plans'])
  })

  it('does not save a menu whose meal has no recipe in the list', async () => {
    const user = await reachOptions([
      {
        emphasis: 'BALANCED',
        slots: [
          filledSlot({ ...LEMON_CHICKEN, recipeVersionId: 'recipe-version-9' }),
        ],
        warnings: [],
      },
    ])
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    expect(postedPaths()).toEqual(['/api/v1/plans'])
  })

  it('stores nothing and lets another menu be chosen when a dish is refused', async () => {
    const select = jest
      .fn()
      .mockResolvedValueOnce(apiError(422, 'PLAN_CANDIDATE_NOT_AVAILABLE'))
      .mockResolvedValueOnce(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(select).toHaveBeenCalledTimes(1))
    expect(apiClient.PATCH).not.toHaveBeenCalled()

    await user.press(screen.getByRole('radio', { name: /^More variety/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(jest.mocked(apiClient.POST).mock.calls[2]?.[1]).toMatchObject({
      body: { meals: [DINNER_SELECTION('recipe-version-2')] },
    })
  })

  it('selects the menu, marks the plan saved and opens the plan', async () => {
    const select = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^More variety/ }),
    )

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(apiClient.POST).toHaveBeenCalledWith(SELECT_PATH, {
      params: { path: { id: 'plan-1' } },
      body: { revision: 1, meals: [DINNER_SELECTION('recipe-version-2')] },
    })
    expect(apiClient.PATCH).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' } },
      body: { revision: 2, status: 'SAVED' },
    })
    expect(showToast).toHaveBeenCalledWith({ message: 'Plan saved.' })
  })

  it('opens the plan even when there is no history', async () => {
    mockCanGoBack.mockReturnValue(false)
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 })),
    })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
  })

  it('does not store the menu twice when saving is retried', async () => {
    const select = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest
      .mocked(apiClient.PATCH)
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
      .mockResolvedValueOnce(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeTruthy()

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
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

  it('keeps the stored menu fixed after a failed save, so no meal of another menu stays behind', async () => {
    const select = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest
      .mocked(apiClient.PATCH)
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
      .mockResolvedValueOnce(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await screen.findByText('The server had a problem. Please try again.')

    await user.press(screen.getByRole('radio', { name: /^More variety/ }))

    expect(
      screen.getByRole('radio', { name: /^Balanced/ }).props.accessibilityState,
    ).toMatchObject({ checked: true })
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(select).toHaveBeenCalledTimes(1)
    expect(jest.mocked(apiClient.POST).mock.calls[1]?.[1]).toMatchObject({
      body: { meals: [DINNER_SELECTION('recipe-version-1')] },
    })
  })

  it('opens the plan instead of archiving it when it was already saved', async () => {
    const archive = jest.fn()
    routePost({ [ARCHIVE_PATH]: archive })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 4, status: 'SAVED' }),
    )
    const user = await reachOptions()

    await user.press(screen.getByRole('button', { name: 'Change settings' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(archive).not.toHaveBeenCalled()
  })

  it('opens the plan after a conflict when the reloaded plan is already saved', async () => {
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiError(409, 'PLAN_REVISION_CONFLICT')),
    })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 5, status: 'SAVED' }),
    )
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await user.press(
      await screen.findByRole('button', { name: 'Reload options' }),
    )

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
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
    getMenus
      .mockResolvedValueOnce(menusResult([BALANCED_MENU], [], 1))
      .mockResolvedValueOnce(menusResult([BALANCED_MENU], [], 5))
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(7)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    expect(
      await screen.findByText(
        'This plan was changed elsewhere. Reload the options and try again.',
      ),
    ).toBeTruthy()

    await user.press(screen.getByRole('button', { name: 'Reload options' }))

    await waitFor(() => expect(getMenus).toHaveBeenCalledTimes(2))
    expect(
      screen.queryByText(
        'This plan was changed elsewhere. Reload the options and try again.',
      ),
    ).toBeNull()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(select.mock.calls).toHaveLength(2)
    expect(jest.mocked(apiClient.POST).mock.calls[2]?.[1]).toMatchObject({
      body: { revision: 5 },
    })
  })

  it('explains an empty result without offering to relax allergies', async () => {
    const user = await renderScreen()
    getMenus.mockResolvedValue(
      menusResult(
        [],
        [
          {
            mealType: 'DINNER',
            consideredCount: 5,
            eligibleCount: 0,
            excluded: [{ reason: 'TOO_SLOW', count: 3 }],
          },
        ],
      ),
    )
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(
      await screen.findByText('No menu fits everyone for this plan.'),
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
    getMenus
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
      .mockResolvedValueOnce(menusResult([BALANCED_MENU]))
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
    await screen.findByText('Choose a menu')
    expect(create).toHaveBeenCalledTimes(2)
    expect(apiClient.GET).toHaveBeenLastCalledWith(
      '/api/v1/plans/{id}/menus',
      expect.objectContaining({ params: { path: { id: 'plan-2' } } }),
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
    expect(screen.getByText('Choose a menu')).toBeTruthy()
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

  it('ignores hardware Back while the menu is being saved', async () => {
    const backSpy = jest.spyOn(BackHandler, 'addEventListener')
    routePost({ [SELECT_PATH]: jest.fn(() => new Promise(() => undefined)) })
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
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
    expect(mockReplace).not.toHaveBeenCalled()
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
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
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

    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(mockBack).not.toHaveBeenCalled()
    expect(
      screen.queryByText('The server had a problem. Please try again.'),
    ).toBeNull()
  })
})
