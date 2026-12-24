import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { randomUUID } from 'expo-crypto'
import { BackHandler } from 'react-native'

import { apiClient } from '@/api/apiClient'
import type {
  FilledMenuSlot,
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
import { addDays, toIsoDate } from '@/utils/dates'

import { CreatePlanScreen } from './CreatePlanScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockCanGoBack = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: {
    GET: jest.fn(),
    POST: jest.fn(),
    PATCH: jest.fn(),
    DELETE: jest.fn(),
  },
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

const MAX: PersonListItem = {
  id: 'person-1',
  name: 'Max',
  age: 34,
  goal: { mode: 'MANUAL', goalType: 'MAINTAIN', dailyKcal: 2100 },
  planReadiness: { ready: true, reasons: [] },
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

const CREATED_PLAN = {
  id: 'plan-1',
  revision: 1,
  participants: [
    {
      personId: 'person-1',
      name: 'Max',
      effectiveTargets: {
        dailyKcal: 2000,
        proteinG: null,
        fatG: null,
        carbsG: null,
      },
    },
  ],
}

const MENU_DATE = toIsoDate(new Date())

const LEMON_CHICKEN: MenuRecipe = {
  images: [],
  recipeId: 'recipe-1',
  recipeVersionId: 'recipe-version-1',
  slug: 'lemon-chicken',
  version: 1,
  title: 'Lemon chicken',
  cuisine: 'Mediterranean',
  totalMinutes: 30,
  kcalPerServing: 500,
}

const BEAN_STEW: MenuRecipe = {
  ...LEMON_CHICKEN,
  recipeVersionId: 'recipe-version-2',
  slug: 'bean-stew',
  title: 'Bean stew',
}

const MAX_PORTIONS: FilledMenuSlot['portions'] = [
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
]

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
    portions: MAX_PORTIONS,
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
const getCandidates = jest.fn()
const getPlan = jest.fn()
const getRecipe = jest.fn()

async function renderScreen(people: PersonListItem[] = [MAX]) {
  getMenus.mockResolvedValue(menusResult([BALANCED_MENU, VARIETY_MENU]))
  jest.mocked(apiClient.GET).mockImplementation(((path: string) => {
    if (path === '/api/v1/people')
      return Promise.resolve(apiResult(200, people))
    if (path === '/api/v1/plans/{id}/menus') return getMenus(path)
    if (path === '/api/v1/plans/{id}/candidates') return getCandidates(path)
    if (path === '/api/v1/recipes/{recipeVersionId}') return getRecipe(path)
    if (
      path === '/api/v1/favorites/ids' ||
      path === '/api/v1/disliked-recipes/ids'
    )
      return Promise.resolve(apiResult(200, { recipeIds: [] }))
    return getPlan(path)
  }) as never)
  await renderWithQuery(<CreatePlanScreen />)
  return userEvent.setup()
}

async function goToLastStep(user: ReturnType<typeof userEvent.setup>) {
  await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
  await user.press(screen.getByRole('button', { name: 'Next' }))
  await screen.findByRole('header', { name: 'When?' })
}

let backSpy: jest.SpyInstance

async function pressHardwareBack() {
  const handler = backSpy.mock.calls.at(-1)?.[1]
  let handled = false
  await act(async () => {
    handled = handler?.({ type: 'hardwareBackPress', timeStamp: 0 }) ?? false
  })
  return handled
}

beforeEach(() => {
  jest.clearAllMocks()
  let keyCounter = 0
  jest
    .mocked(randomUUID)
    .mockImplementation(() => `key-${++keyCounter}-0000000000000000`)
  mockCanGoBack.mockReturnValue(true)
  jest.mocked(apiClient.POST).mockResolvedValue(apiResult(201, CREATED_PLAN))
  backSpy = jest.spyOn(BackHandler, 'addEventListener')
})

afterEach(() => {
  backSpy.mockRestore()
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
  it('creates the draft from the two steps and shows the options', async () => {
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

  it('does not plan extra portions without a person', async () => {
    const user = await renderScreen([])
    await user.press(await screen.findByRole('button', { name: 'Next' }))

    expect(
      await screen.findByText(
        'Pick at least one person. Extra portions are added on top of a person.',
      ),
    ).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Who is eating?' })).toBeTruthy()
    expect(apiClient.POST).not.toHaveBeenCalled()
  })

  it('sends extra portions together with the person and the cooking time', async () => {
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.press(
      screen.getByRole('checkbox', { name: 'Add extra portions for guests' }),
    )
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('radio', { name: 'Up to 15 min' }))

    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    expect(apiClient.POST).toHaveBeenCalledWith(
      '/api/v1/plans',
      expect.objectContaining({
        body: expect.objectContaining({
          participantIds: ['person-1'],
          extraPortions: 1,
          modes: expect.objectContaining({ maxCookingMinutes: 15 }),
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
  it('leaves the flow from the first step', async () => {
    await renderScreen()
    await screen.findByRole('header', { name: 'Who is eating?' })

    expect(await pressHardwareBack()).toBe(true)

    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('opens the plans when there is nowhere to go back to', async () => {
    mockCanGoBack.mockReturnValue(false)
    await renderScreen()
    await screen.findByRole('header', { name: 'Who is eating?' })

    await pressHardwareBack()

    expect(mockReplace).toHaveBeenCalledWith('/')
  })

  it('goes one step back instead of leaving the flow', async () => {
    const user = await renderScreen()
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('header', { name: 'When?' })

    expect(await pressHardwareBack()).toBe(true)

    expect(
      await screen.findByRole('header', { name: 'Who is eating?' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('checkbox', { name: /^Max, 34/ }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('keeps the days and the cooking time when hardware Back returns to the people', async () => {
    const user = await renderScreen()
    await goToLastStep(user)
    await user.press(screen.getByRole('radio', { name: '3 days' }))
    await user.press(screen.getByRole('radio', { name: 'Up to 30 min' }))

    await pressHardwareBack()
    await user.press(await screen.findByRole('button', { name: 'Next' }))

    expect(
      (await screen.findByRole('radio', { name: '3 days' })).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('radio', { name: 'Up to 30 min' }).props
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

    expect(screen.getByRole('header', { name: 'When?' })).toBeTruthy()
    expect(apiClient.POST).toHaveBeenCalledTimes(1)
  })
})

describe('CreatePlanScreen options', () => {
  const SELECT_PATH = '/api/v1/plans/{id}/select-menu'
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

  it('shows the first menu with its meals and switches to another one', async () => {
    const user = await reachOptions()

    expect(await screen.findByText('Lemon chicken')).toBeTruthy()
    expect(screen.queryByText('Bean stew')).toBeNull()
    expect(
      screen.getByRole('radio', { name: 'Balanced' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
    expect(screen.getByText('1 of 1 meals')).toBeTruthy()
    expect(
      screen.getByText(
        'Mediterranean · 30 min · 500 kcal per serving · Servings: 1',
      ),
    ).toBeTruthy()
    expect(screen.getByText('Contains: Milk · details')).toBeTruthy()

    await user.press(screen.getByRole('radio', { name: 'More variety' }))

    expect(screen.getByText('Bean stew')).toBeTruthy()
    expect(screen.queryByText('Lemon chicken')).toBeNull()
    expect(
      screen.getByText(
        'No known conflict with the profiles. This is not a guarantee, always check the labels.',
      ),
    ).toBeTruthy()
  })

  it('shows the daily goal, the planned part and the portions of each person', async () => {
    await reachOptions()

    expect(await screen.findByText('Calories for this day')).toBeTruthy()
    expect(screen.getByText('Daily goal: 2,000 kcal')).toBeTruthy()
    expect(
      screen.getByText('Planned for these meals: 700 kcal (35% of the goal)'),
    ).toBeTruthy()
    expect(screen.getByText('Portions in the menu: 700 kcal')).toBeTruthy()
    expect(screen.getByText(/Planned, not eaten/)).toBeTruthy()
  })

  it('saves the first menu when no other one was picked', async () => {
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 })),
    })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await screen.findByText('Lemon chicken')

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(jest.mocked(apiClient.POST).mock.calls[1]?.[1]).toMatchObject({
      body: { meals: [DINNER_SELECTION('recipe-version-1')] },
    })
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

    expect(await screen.findByText('Shared ingredients')).toBeTruthy()
    expect(screen.getByText('2 of 2 meals')).toBeTruthy()
    expect(screen.getByText('Lemon chicken comes up 2 times.')).toBeTruthy()
    expect(screen.getAllByText('Lemon chicken')).toHaveLength(1)
    const dayChips = screen
      .getAllByRole('radio')
      .filter(
        ({ props }) =>
          !/^(Balanced|More|Shared)/.test(String(props.accessibilityLabel)),
      )
    expect(dayChips).toHaveLength(2)
    expect(dayChips[0]?.props.accessibilityState).toMatchObject({
      checked: true,
    })
  })

  it('warns when few recipes fit a meal type, so dishes repeat', async () => {
    const nextDate = toIsoDate(addDays(new Date(), 1))
    const user = await renderScreen()
    getMenus.mockResolvedValue(
      menusResult(
        [
          {
            emphasis: 'BALANCED',
            slots: [
              filledSlot(LEMON_CHICKEN, 'DINNER', MENU_DATE),
              filledSlot(LEMON_CHICKEN, 'DINNER', nextDate),
            ],
            warnings: [],
          },
        ],
        [
          {
            mealType: 'DINNER',
            consideredCount: 5,
            eligibleCount: 1,
            excluded: [],
          },
        ],
      ),
    )
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(
      await screen.findByText(
        'Dinner: few recipes fit everyone (1), so some dishes repeat.',
      ),
    ).toBeTruthy()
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
    expect(screen.getByText('Meals without a dish: 1')).toBeTruthy()
    expect(screen.getByRole('button', { name: /· Dinner$/ })).toBeTruthy()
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

  it('swaps one dish of the menu before it is saved', async () => {
    const select = jest
      .fn()
      .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 }))
    routePost({ [SELECT_PATH]: select })
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    getCandidates.mockResolvedValue(
      apiResult(200, {
        mealDate: MENU_DATE,
        mealType: 'DINNER',
        consideredCount: 2,
        excluded: [],
        candidates: [
          {
            candidateId: LEMON_CHICKEN.recipeVersionId,
            recipe: LEMON_CHICKEN,
            servingsNeeded: 1,
            extraPortions: 0,
            portions: MAX_PORTIONS,
            warnings: [],
          },
          {
            candidateId: BEAN_STEW.recipeVersionId,
            recipe: BEAN_STEW,
            servingsNeeded: 1,
            extraPortions: 0,
            portions: MAX_PORTIONS,
            warnings: [],
          },
        ],
      }),
    )
    const user = await reachOptions()
    await screen.findByText('Lemon chicken')

    await user.press(
      screen.getByRole('button', { name: 'More for Lemon chicken' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))
    const stew = await screen.findByRole('button', { name: 'Choose Bean stew' })
    expect(screen.getAllByText('Contains: Milk · details')).toHaveLength(2)
    await user.press(stew)

    expect(screen.getByText('Bean stew')).toBeTruthy()
    expect(screen.queryByText('Lemon chicken')).toBeNull()
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(select).toHaveBeenCalledTimes(1)
    expect(apiClient.POST).toHaveBeenCalledWith(SELECT_PATH, {
      params: { path: { id: 'plan-1' } },
      body: { revision: 1, meals: [DINNER_SELECTION('recipe-version-2')] },
    })
  })

  it('names each meal for a screen reader and shows the recipe with the portions on a tap', async () => {
    getRecipe.mockReturnValue(new Promise(() => undefined))
    const user = await reachOptions()
    const meal = await screen.findByRole('button', {
      name: 'Dinner. Lemon chicken. Mediterranean · 30 min · 500 kcal per serving · Servings: 1',
    })

    await user.press(meal)

    expect(screen.getByRole('header', { name: 'Lemon chicken' })).toBeTruthy()
    expect(getRecipe).toHaveBeenCalledTimes(1)
  })

  it('shows how a dish of the menu is cooked before it is chosen', async () => {
    getRecipe.mockResolvedValue(
      apiResult(200, {
        recipe: {
          ...LEMON_CHICKEN,
          status: 'PUBLISHED',
          summary: 'Bright and quick',
          difficulty: 1,
          servings: 2,
          activeMinutes: 20,
          unattendedMinutes: 10,
          isVegetarian: false,
          isVegan: false,
        },
        ingredients: [
          {
            localId: 'ingredient-0',
            images: [],
            foodKey: 'chicken',
            foodRevision: 1,
            name: 'Chicken',
            role: 'MAIN',
            required: true,
            form: 'RAW',
            totalGrams: 300,
            displayAmount: null,
            displayUnit: null,
            source: {
              kind: 'USDA_FDC',
              description: 'Chicken',
              retrievedOn: '2026-11-28',
              url: null,
              isEstimate: false,
            },
            safety: null,
          },
        ],
        steps: [
          {
            n: 1,
            phase: 'COOK',
            attended: true,
            durationMinutes: 15,
            text: 'Roast the chicken with lemon.',
            ingredientIds: ['ingredient-0'],
          },
        ],
      }),
    )
    const user = await reachOptions()

    await user.press(
      await screen.findByRole('button', { name: 'More for Lemon chicken' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'View recipe' }))

    expect(await screen.findByText('Chicken: 300 g')).toBeTruthy()
    expect(screen.getByText('Max: 1 × serving, 700 kcal')).toBeTruthy()
    expect(screen.getByText(/Roast the chicken with lemon\./)).toBeTruthy()
    expect(
      screen.getByText(
        'Mediterranean · 30 min · amounts for 2 servings as written',
      ),
    ).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/recipes/{recipeVersionId}',
      { params: { path: { recipeVersionId: 'recipe-version-1' } } },
    )
  })

  it('shows the warnings of a meal behind one link', async () => {
    const warned = filledSlot(LEMON_CHICKEN)
    if (warned.status !== 'FILLED') throw new Error('expected a filled slot')
    const user = await reachOptions([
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

    const notice =
      'Max’s portion is limited to the allowed range, so the calories differ from the goal.'
    const link = await screen.findByRole('button', {
      name: 'Contains: Milk · Notes: 1 · details',
    })
    expect(screen.queryByText(notice)).toBeNull()

    await user.press(link)

    expect(screen.getByText(notice)).toBeTruthy()
    expect(screen.getByText('Contains: Milk')).toBeTruthy()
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

  it('opens the plan after a conflict when the plan read again is already saved', async () => {
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiError(409, 'PLAN_REVISION_CONFLICT')),
    })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 5, status: 'SAVED', meals: [] }),
    )
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(getPlan).toHaveBeenCalledTimes(1)
    expect(apiClient.PATCH).not.toHaveBeenCalled()
  })

  it('marks the plan saved without choosing the menu again when the answer to the choice was lost', async () => {
    const select = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(apiError(409, 'PLAN_REVISION_CONFLICT'))
    routePost({ [SELECT_PATH]: select })
    getPlan.mockResolvedValue(
      apiResult(200, {
        id: 'plan-1',
        revision: 2,
        status: 'DRAFT',
        meals: [
          {
            mealDate: MENU_DATE,
            mealType: 'DINNER',
            recipe: { recipeVersionId: 'recipe-version-1' },
          },
        ],
      }),
    )
    jest.mocked(apiClient.PATCH).mockResolvedValue(apiResult(200, savedPlan(3)))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(select).toHaveBeenCalledTimes(1))
    await screen.findByRole('button', { name: 'Save plan' })

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(select).toHaveBeenCalledTimes(2)
    expect(apiClient.PATCH).toHaveBeenCalledTimes(1)
    expect(apiClient.PATCH).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' } },
      body: { revision: 2, status: 'SAVED' },
    })
    expect(screen.queryByRole('button', { name: 'Reload options' })).toBeNull()
  })

  it('opens the plan when the answer to marking it saved was lost', async () => {
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiResult(200, { id: 'plan-1', revision: 2 })),
    })
    jest
      .mocked(apiClient.PATCH)
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(apiError(409, 'PLAN_REVISION_CONFLICT'))
    getPlan.mockResolvedValue(apiResult(200, { ...savedPlan(3), meals: [] }))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(apiClient.PATCH).toHaveBeenCalledTimes(1))
    await screen.findByRole('button', { name: 'Save plan' })

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(PLAN_ROUTE))
    expect(apiClient.PATCH).toHaveBeenCalledTimes(2)
    expect(postedPaths().filter((path) => path === SELECT_PATH)).toHaveLength(1)
  })

  it('reloads the plan after a revision conflict and saves with the new revision', async () => {
    const select = jest
      .fn()
      .mockResolvedValueOnce(apiError(409, 'PLAN_REVISION_CONFLICT'))
      .mockResolvedValueOnce(apiResult(200, { id: 'plan-1', revision: 6 }))
    routePost({ [SELECT_PATH]: select })
    getPlan.mockResolvedValue(
      apiResult(200, { id: 'plan-1', revision: 5, status: 'DRAFT', meals: [] }),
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

  async function openSettings(user: ReturnType<typeof userEvent.setup>) {
    await user.press(screen.getByRole('button', { name: 'Change settings' }))
    await screen.findByRole('header', { name: 'Who is eating?' })
  }

  it('opens the settings and returns to the same menu without any request', async () => {
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^More variety/ }),
    )
    await openSettings(user)
    await user.press(screen.getByRole('button', { name: 'Back to the menu' }))

    expect(await screen.findByText('Choose a menu')).toBeTruthy()
    expect(
      screen.getByRole('radio', { name: /^More variety/ }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    expect(getMenus).toHaveBeenCalledTimes(1)
    expect(getPlan).not.toHaveBeenCalled()
    expect(postedPaths()).toEqual(['/api/v1/plans'])
  })

  it('leaves the screen from the menu with Close and keeps the draft', async () => {
    const user = await reachOptions()

    await user.press(screen.getByRole('button', { name: 'Close' }))

    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(showToast).toHaveBeenCalledWith({
      message: 'The draft stays in your plans.',
    })
    expect(postedPaths()).toEqual(['/api/v1/plans'])
    expect(getPlan).not.toHaveBeenCalled()
  })

  it('leaves the screen from a menu with no meal at all', async () => {
    const user = await renderScreen()
    getMenus.mockResolvedValue(menusResult([]))
    await goToLastStep(user)
    await user.press(screen.getByRole('button', { name: 'Generate options' }))
    await screen.findByText('No menu fits everyone for this plan.')

    await user.press(screen.getByRole('button', { name: 'Close' }))

    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('goes from the menu to the settings and back with hardware Back, writing nothing', async () => {
    const user = await reachOptions()
    await user.press(
      await screen.findByRole('radio', { name: /^More variety/ }),
    )

    expect(await pressHardwareBack()).toBe(true)
    expect(
      await screen.findByRole('header', { name: 'Who is eating?' }),
    ).toBeTruthy()
    expect(await pressHardwareBack()).toBe(true)

    expect(await screen.findByText('Choose a menu')).toBeTruthy()
    expect(
      screen.getByRole('radio', { name: /^More variety/ }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    expect(getMenus).toHaveBeenCalledTimes(1)
    expect(postedPaths()).toEqual(['/api/v1/plans'])
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('shows the settings the menu was made with and drops edits that were not applied', async () => {
    const user = await reachOptions()
    await openSettings(user)
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(await screen.findByRole('radio', { name: '7 days' }))
    await user.press(screen.getByRole('button', { name: 'Back' }))
    await user.press(
      await screen.findByRole('button', { name: 'Back to the menu' }),
    )

    await openSettings(user)
    await user.press(screen.getByRole('button', { name: 'Next' }))

    expect(
      (await screen.findByRole('radio', { name: '1 day' })).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('keeps the previous menu when the new options cannot be generated', async () => {
    const create = jest
      .fn()
      .mockResolvedValueOnce(apiResult(201, CREATED_PLAN))
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
    routePost({ '/api/v1/plans': create })
    const user = await reachOptions()
    await openSettings(user)
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )

    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeTruthy()
    await user.press(screen.getByRole('button', { name: 'Back' }))
    await user.press(
      await screen.findByRole('button', { name: 'Back to the menu' }),
    )

    expect(await screen.findByText('Lemon chicken')).toBeTruthy()
    expect(getMenus).toHaveBeenCalledTimes(1)
    expect(apiClient.DELETE).not.toHaveBeenCalled()
  })

  function createTwice() {
    routePost({
      '/api/v1/plans': jest
        .fn()
        .mockResolvedValueOnce(apiResult(201, CREATED_PLAN))
        .mockResolvedValueOnce(
          apiResult(201, { ...CREATED_PLAN, id: 'plan-2' }),
        ),
    })
  }

  async function regenerate() {
    const user = await reachOptions()
    await openSettings(user)
    await user.press(screen.getByRole('button', { name: 'Next' }))
    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )
  }

  const LIMITED = () => apiError(429, 'RATE_LIMITED', { retryAfterSeconds: 40 })

  it('deletes the new draft and keeps the settings when the options are refused for too many requests', async () => {
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const user = await renderScreen()
    getMenus.mockResolvedValue(LIMITED())
    await goToLastStep(user)

    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({
        message: 'Too many requests. Try again in 40 s.',
        variant: 'error',
      }),
    )
    expect(apiClient.DELETE).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' }, query: { revision: 1 } },
    })
    expect(screen.getByRole('header', { name: 'When?' })).toBeTruthy()
    expect(screen.queryByText('Choose a menu')).toBeNull()
    expect(getMenus).toHaveBeenCalledTimes(1)
  })

  it('shows the previous options and keeps their draft when new options are refused for too many requests', async () => {
    createTwice()
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const user = await reachOptions()
    getMenus.mockResolvedValueOnce(LIMITED())
    await openSettings(user)
    await user.press(screen.getByRole('button', { name: 'Next' }))

    await user.press(
      await screen.findByRole('button', { name: 'Generate options' }),
    )

    expect(await screen.findByText('Lemon chicken')).toBeTruthy()
    expect(showToast).toHaveBeenCalledWith({
      message:
        'Too many requests. Try again in 40 s. Your previous options are still here.',
      variant: 'error',
    })
    expect(apiClient.DELETE).toHaveBeenCalledTimes(1)
    expect(apiClient.DELETE).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-2' }, query: { revision: 1 } },
    })
    expect(getMenus).toHaveBeenCalledTimes(2)
  })

  it('switches menus without asking for new options', async () => {
    const user = await reachOptions()

    await user.press(screen.getByRole('radio', { name: /^More variety/ }))
    await user.press(screen.getByRole('radio', { name: /^Balanced/ }))

    expect(screen.getByText('Lemon chicken')).toBeTruthy()
    expect(getMenus).toHaveBeenCalledTimes(1)
  })

  it('deletes the previous draft only after the new one is created', async () => {
    createTwice()
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))

    await regenerate()

    await screen.findByText('Choose a menu')
    await waitFor(() => expect(apiClient.DELETE).toHaveBeenCalledTimes(1))
    expect(postedPaths()).toEqual(['/api/v1/plans', '/api/v1/plans'])
    expect(apiClient.DELETE).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' }, query: { revision: 1 } },
    })
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/menus',
      expect.objectContaining({ params: { path: { id: 'plan-2' } } }),
    )
  })

  it('says nothing when the previous draft is already gone', async () => {
    createTwice()
    jest
      .mocked(apiClient.DELETE)
      .mockResolvedValue(apiError(404, 'PLAN_NOT_FOUND'))

    await regenerate()

    await waitFor(() => expect(apiClient.DELETE).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Choose a menu')).toBeTruthy()
    expect(showToast).not.toHaveBeenCalled()
  })

  it.each([
    ['it changed elsewhere', apiError(409, 'PLAN_REVISION_CONFLICT')],
    ['the server fails', apiError(500, 'INTERNAL')],
  ])(
    'keeps the new menu and the previous draft when %s',
    async (_name, failure) => {
      createTwice()
      jest.mocked(apiClient.DELETE).mockResolvedValue(failure)

      await regenerate()

      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith({
          message:
            'The previous draft could not be deleted. It stays in your plans.',
        }),
      )
      expect(screen.getByText('Choose a menu')).toBeTruthy()
    },
  )

  it('ignores hardware Back while the menu is being saved', async () => {
    routePost({ [SELECT_PATH]: jest.fn(() => new Promise(() => undefined)) })
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))
    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    expect(await pressHardwareBack()).toBe(true)

    expect(screen.getByText('Choose a menu')).toBeTruthy()
    expect(getPlan).not.toHaveBeenCalled()
    expect(apiClient.DELETE).not.toHaveBeenCalled()
  })

  it('goes back to the settings after a conflict when the plan was deleted meanwhile', async () => {
    routePost({
      [SELECT_PATH]: jest
        .fn()
        .mockResolvedValue(apiError(409, 'PLAN_REVISION_CONFLICT')),
    })
    getPlan.mockResolvedValue(apiError(404, 'PLAN_NOT_FOUND'))
    const user = await reachOptions()
    await user.press(await screen.findByRole('radio', { name: /^Balanced/ }))

    await user.press(screen.getByRole('button', { name: 'Save plan' }))

    expect(await screen.findByRole('header', { name: 'When?' })).toBeTruthy()
    expect(showToast).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('button', { name: 'Back to the menu' }),
    ).toBeNull()
  })
})
