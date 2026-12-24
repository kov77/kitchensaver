import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'

import { apiClient } from '@/api/apiClient'
import { getPlanKey } from '@/api/queryKeys'
import type { PlanDetail, PlanMeal } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { showToast } from '@/core/toast/toastStore'
import {
  createTestQueryClient,
  renderWithQuery,
} from '@/test-utils/renderWithQuery'

import { CHANGED_MEAL_HIGHLIGHT_MS } from './constants'
import { PlanScreen } from './PlanScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockPush = jest.fn()
const mockCanGoBack = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn() },
}))

jest.mock('@/core/toast/toastStore', () => ({ showToast: jest.fn() }))

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ planId: 'plan-1' }),
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    push: mockPush,
    canGoBack: mockCanGoBack,
  }),
}))

function mealWith(changes: Partial<PlanMeal> = {}): PlanMeal {
  return {
    id: 'meal-1',
    mealDate: '2026-12-07',
    mealType: 'DINNER',
    status: 'PLANNED',
    recipe: {
      images: [],
      recipeId: 'recipe-1',
      recipeVersionId: 'version-1',
      slug: 'lentil-soup',
      version: 1,
      title: 'Lentil soup',
      cuisine: 'Mediterranean',
      totalMinutes: 35,
      kcalPerServing: 500,
    },
    servingsNeeded: 3,
    portions: [],
    ...changes,
  }
}

function participantWith(
  personId: string,
  name: string,
  dailyKcal: number,
): PlanDetail['participants'][number] {
  return {
    personId,
    name,
    selectedAt: '2026-12-06T10:00:00.000Z',
    goal: {
      mode: 'MANUAL',
      goalType: 'MAINTAIN',
      dailyKcal,
      proteinG: null,
      fatG: null,
      carbsG: null,
      maintenanceKcal: null,
      goalRevision: 1,
    },
    restrictions: { allergyStatus: 'NONE', allergies: [], exclusions: [] },
    preferences: [],
    dailyKcalOverride: null,
    kcalWarningConfirmedFor: null,
    effectiveTargets: { dailyKcal, proteinG: null, fatG: null, carbsG: null },
  }
}

function portionWith(
  personId: string,
  targetKcal: number,
  kcal: number,
): PlanMeal['portions'][number] {
  return {
    personId,
    factor: kcal / 500,
    kcal,
    targetKcal,
    deviationRatio: (kcal - targetKcal) / targetKcal,
    bound: null,
  }
}

function planWith(changes: Partial<PlanDetail> = {}): PlanDetail {
  return {
    id: 'plan-1',
    label: null,
    status: 'SAVED',
    periodStart: '2026-12-07',
    days: 2,
    timezone: 'Europe/Kyiv',
    participantCount: 2,
    mealCount: 1,
    extraPortions: 0,
    revision: 3,
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
    mealTypes: ['BREAKFAST', 'DINNER'],
    modes: {
      maxCookingMinutes: null,
      budgetTier: null,
      pantryMode: null,
      macroFit: false,
      variety: false,
      prepAhead: false,
    },
    participants: [],
    meals: [mealWith()],
    ...changes,
  }
}

const CANDIDATES_PATH = '/api/v1/plans/{id}/candidates'

const BEAN_STEW_CANDIDATE = {
  candidateId: 'version-2',
  recipe: {
    ...mealWith().recipe,
    recipeId: 'recipe-2',
    recipeVersionId: 'version-2',
    title: 'Bean stew',
  },
  servingsNeeded: 3,
  extraPortions: 0,
  portions: [],
  warnings: [],
}

function respondWith(plan: PlanDetail) {
  jest.mocked(apiClient.GET).mockImplementation(((path: string) => {
    if (
      path === '/api/v1/favorites/ids' ||
      path === '/api/v1/disliked-recipes/ids'
    )
      return Promise.resolve(apiResult(200, { recipeIds: [] }))
    if (path === CANDIDATES_PATH)
      return Promise.resolve(
        apiResult(200, {
          mealDate: '2026-12-07',
          mealType: 'DINNER',
          consideredCount: 2,
          excluded: [],
          candidates: [
            { ...BEAN_STEW_CANDIDATE, candidateId: 'version-1' },
            BEAN_STEW_CANDIDATE,
          ],
        }),
      )
    return Promise.resolve(apiResult(200, plan))
  }) as never)
}

beforeEach(() => {
  jest.clearAllMocks()
  mockCanGoBack.mockReturnValue(true)
})

const PREVIEW_PATH = '/api/v1/plans/{id}/preview-replacements'
const SELECT_MENU_PATH = '/api/v1/plans/{id}/select-menu'

function stewSlot(mealType: PlanMeal['mealType'] = 'DINNER') {
  return {
    mealDate: '2026-12-07',
    mealType,
    status: 'FILLED',
    locked: false,
    candidateId: 'version-2',
    servingsNeeded: 3,
    portions: [],
    warnings: [],
  }
}

function previewWith(slots: object[]) {
  return apiResult(200, {
    revision: 3,
    slots,
    recipes: [BEAN_STEW_CANDIDATE.recipe],
  })
}

function routePost(handlers: Record<string, jest.Mock>) {
  jest
    .mocked(apiClient.POST)
    .mockImplementation(((path: string, options: object) =>
      handlers[path]?.(options)) as never)
}

describe('PlanScreen', () => {
  it('asks for the plan that is in the address', async () => {
    respondWith(planWith())

    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Lentil soup')
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' } },
    })
  })

  it('shows a plan written a moment ago without reading it again', async () => {
    respondWith(planWith())
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(getPlanKey('plan-1'), planWith())

    await renderWithQuery(<PlanScreen />, queryClient)

    expect(await screen.findByText('Lentil soup')).toBeTruthy()
    expect(apiClient.GET).not.toHaveBeenCalledWith(
      '/api/v1/plans/{id}',
      expect.anything(),
    )
  })

  it('shows one day at a time and an empty meal as a place to fill', async () => {
    respondWith(planWith())
    await renderWithQuery(<PlanScreen />)

    const monday = await screen.findByRole('radio', {
      name: /^Mon, Dec 7$/,
    })
    expect(monday.props.accessibilityState).toMatchObject({ checked: true })
    expect(screen.getByText('Lentil soup')).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('radio', { name: /^Tue, Dec 8$/ }))

    expect(screen.getAllByText('No dish yet')).toHaveLength(2)
    expect(
      screen.getByRole('button', { name: 'Find a dish for Dinner' }),
    ).toBeTruthy()
    expect(screen.queryByText('Lentil soup')).toBeNull()
  })

  it('shows the goal, the planned part and the portions of each person for the chosen day only', async () => {
    respondWith(
      planWith({
        participants: [
          participantWith('person-1', 'Anna', 2000),
          participantWith('person-2', 'Ben', 2400),
        ],
        meals: [
          mealWith({
            portions: [
              portionWith('person-1', 600, 625),
              portionWith('person-2', 720, 750),
            ],
          }),
          mealWith({
            id: 'meal-2',
            mealDate: '2026-12-08',
            portions: [portionWith('person-1', 600, 500)],
          }),
        ],
      }),
    )
    await renderWithQuery(<PlanScreen />)

    expect(await screen.findByText('Calories for this day')).toBeTruthy()
    expect(screen.getByText('Daily goal: 2,000 kcal')).toBeTruthy()
    expect(screen.getByText('Daily goal: 2,400 kcal')).toBeTruthy()
    expect(
      screen.getByText('Planned for these meals: 600 kcal (30% of the goal)'),
    ).toBeTruthy()
    expect(
      screen.getByText('Planned for these meals: 720 kcal (30% of the goal)'),
    ).toBeTruthy()
    expect(screen.getByText('Portions in the menu: 625 kcal')).toBeTruthy()
    expect(screen.getByText('Portions in the menu: 750 kcal')).toBeTruthy()
    expect(screen.getByText(/Planned, not eaten/)).toBeTruthy()
  })

  it('lists the meals without a dish and goes to the day of one', async () => {
    respondWith(planWith())
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)

    expect(await screen.findByText('Meals without a dish: 3')).toBeTruthy()
    await user.press(
      screen.getByRole('button', { name: 'Tue, Dec 8 · Dinner' }),
    )

    expect(
      screen.getByRole('radio', { name: /^Tue, Dec 8$/ }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('button', { name: 'Find a dish for Dinner' }),
    ).toBeTruthy()
  })

  it('fills an empty meal with a dish chosen from the others', async () => {
    respondWith(planWith())
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(200, planWith({ revision: 4 })))
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)
    await user.press(
      await screen.findByRole('button', { name: 'Tue, Dec 8 · Dinner' }),
    )

    await user.press(
      screen.getByRole('button', { name: 'Find a dish for Dinner' }),
    )
    const choices = await screen.findAllByRole('button', {
      name: 'Choose Bean stew',
    })
    expect(choices).toHaveLength(2)
    await user.press(choices[1]!)

    expect(apiClient.POST).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/select-candidate',
      {
        params: { path: { id: 'plan-1' } },
        body: {
          revision: 3,
          mealDate: '2026-12-08',
          mealType: 'DINNER',
          candidateId: 'version-2',
        },
      },
    )
  })

  it('shows the plan of the answer after a dish is chosen, without reading the plan again', async () => {
    respondWith(planWith())
    jest.mocked(apiClient.POST).mockResolvedValue(
      apiResult(
        200,
        planWith({
          revision: 4,
          meals: [mealWith({ recipe: BEAN_STEW_CANDIDATE.recipe })],
        }),
      ),
    )
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)
    await user.press(
      await screen.findByRole('button', { name: 'More for Lentil soup' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))

    await user.press(
      await screen.findByRole('button', { name: 'Choose Bean stew' }),
    )

    expect(await screen.findByText('Bean stew')).toBeTruthy()
    expect(
      jest
        .mocked(apiClient.GET)
        .mock.calls.filter(
          (call: unknown[]) => call[0] === '/api/v1/plans/{id}',
        ),
    ).toHaveLength(1)
  })

  it('swaps one meal of a saved plan with the plan revision', async () => {
    respondWith(planWith())
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(200, planWith({ revision: 4 })))
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)

    await user.press(
      await screen.findByRole('button', { name: 'More for Lentil soup' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))
    await user.press(
      await screen.findByRole('button', { name: 'Choose Bean stew' }),
    )

    expect(apiClient.POST).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/select-candidate',
      {
        params: { path: { id: 'plan-1' } },
        body: {
          revision: 3,
          mealDate: '2026-12-07',
          mealType: 'DINNER',
          candidateId: 'version-2',
        },
      },
    )
  })

  it('opens the recipe of another dish from its own button in the swap sheet', async () => {
    respondWith(planWith())
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)
    await user.press(
      await screen.findByRole('button', { name: 'More for Lentil soup' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))

    await user.press(
      await screen.findByRole('button', { name: 'Recipe of Bean stew' }),
    )

    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/recipes/{recipeVersionId}',
      { params: { path: { recipeVersionId: 'version-2' } } },
    )
    expect(apiClient.POST).not.toHaveBeenCalled()
  })

  it('shows other dishes without repeating the ones already shown and says when none are left', async () => {
    const pages: Record<string, object[]> = {
      'version-1': [BEAN_STEW_CANDIDATE],
      'version-1,version-2': [
        {
          ...BEAN_STEW_CANDIDATE,
          candidateId: 'version-3',
          recipe: {
            ...BEAN_STEW_CANDIDATE.recipe,
            recipeVersionId: 'version-3',
            title: 'Rice bowl',
          },
        },
      ],
    }
    jest.mocked(apiClient.GET).mockImplementation(((
      path: string,
      options: { params: { query?: { excludedCandidateIds?: string[] } } },
    ) => {
      if (
        path === '/api/v1/favorites/ids' ||
        path === '/api/v1/disliked-recipes/ids'
      )
        return Promise.resolve(apiResult(200, { recipeIds: [] }))
      if (path !== CANDIDATES_PATH)
        return Promise.resolve(apiResult(200, planWith()))
      const shown = (options.params.query?.excludedCandidateIds ?? []).join()
      return Promise.resolve(
        apiResult(200, {
          mealDate: '2026-12-07',
          mealType: 'DINNER',
          consideredCount: 3,
          excluded: [],
          candidates: pages[shown] ?? [],
        }),
      )
    }) as never)
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)
    await user.press(
      await screen.findByRole('button', { name: 'More for Lentil soup' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))
    expect(await screen.findByText('Bean stew')).toBeTruthy()

    await user.press(screen.getByRole('button', { name: 'Show other dishes' }))

    expect(await screen.findByText('Rice bowl')).toBeTruthy()
    expect(screen.queryByText('Bean stew')).toBeNull()
    await user.press(screen.getByRole('button', { name: 'Show other dishes' }))
    expect(
      await screen.findByText(
        'You have seen every dish that fits this meal for everyone.',
      ),
    ).toBeTruthy()
    await user.press(
      screen.getByRole('button', { name: 'Show the first dishes again' }),
    )
    expect(await screen.findByText('Bean stew')).toBeTruthy()
  })

  it('marks the replaced dish for a moment after the swap', async () => {
    jest.useFakeTimers()
    respondWith(planWith())
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(200, planWith({ revision: 4 })))
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
    await renderWithQuery(<PlanScreen />)
    await user.press(
      await screen.findByRole('button', { name: 'More for Lentil soup' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))

    await user.press(
      await screen.findByRole('button', { name: 'Choose Bean stew' }),
    )

    expect(
      await screen.findByRole('button', { name: /Just changed$/ }),
    ).toBeTruthy()
    await act(async () => {
      jest.advanceTimersByTime(CHANGED_MEAL_HIGHLIGHT_MS)
    })
    expect(screen.queryByRole('button', { name: /Just changed$/ })).toBeNull()
    jest.useRealTimers()
  })

  it('keeps the swap sheet open and busy until the meal is replaced', async () => {
    respondWith(planWith())
    const answer: { send: (result: never) => void } = { send: () => undefined }
    jest.mocked(apiClient.POST).mockReturnValue(
      new Promise((resolve) => {
        answer.send = resolve
      }),
    )
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)
    await user.press(
      await screen.findByRole('button', { name: 'More for Lentil soup' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Other dishes' }))

    await user.press(
      await screen.findByRole('button', { name: 'Choose Bean stew' }),
    )
    await user.press(screen.getByRole('button', { name: 'Close' }))

    expect(
      screen.getByRole('button', { name: 'Choose Bean stew', busy: true }),
    ).toBeDisabled()
    answer.send(apiResult(200, planWith({ revision: 4 })))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Choose Bean stew' }),
      ).toBeNull(),
    )
    expect(
      jest
        .mocked(apiClient.GET)
        .mock.calls.filter((call: unknown[]) => call[0] === CANDIDATES_PATH),
    ).toHaveLength(1)
  })

  it('shows the meals of a day from breakfast to dinner with their facts', async () => {
    respondWith(
      planWith({
        mealCount: 2,
        meals: [
          mealWith(),
          mealWith({
            id: 'meal-2',
            mealType: 'BREAKFAST',
            recipe: { ...mealWith().recipe, title: 'Oat porridge' },
          }),
        ],
      }),
    )

    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Oat porridge')
    const titles = screen
      .getAllByRole('button')
      .map((button) => String(button.props.accessibilityLabel))
      .filter((label) => /^(Breakfast|Dinner)\./.test(label))
    expect(titles).toEqual([
      'Breakfast. Oat porridge. Mediterranean · 35 min · 500 kcal per serving · Servings: 3',
      'Dinner. Lentil soup. Mediterranean · 35 min · 500 kcal per serving · Servings: 3',
    ])
  })

  it('shows the picture of a meal only when the server has one', async () => {
    respondWith(
      planWith({
        mealCount: 2,
        meals: [
          mealWith({
            recipe: {
              ...mealWith().recipe,
              images: [
                {
                  url: 'https://images.example.test/catalog/v1/x-288.webp',
                  width: 288,
                  height: 288,
                },
              ],
            },
          }),
          mealWith({
            id: 'meal-2',
            mealType: 'BREAKFAST',
            recipe: { ...mealWith().recipe, title: 'Oat porridge' },
          }),
        ],
      }),
    )

    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Oat porridge')
    expect(screen.getAllByTestId('catalog-image')).toHaveLength(1)
    expect(screen.getAllByTestId('catalog-image-placeholder')).toHaveLength(1)
  })

  it('uses the label as the title without the dates and the state under it', async () => {
    respondWith(planWith({ label: 'Week 50' }))

    await renderWithQuery(<PlanScreen />)

    expect(await screen.findByRole('header', { name: 'Week 50' })).toBeTruthy()
    expect(screen.queryByText(/Saved/)).toBeNull()
  })

  it('opens Cook Mode for the meal that was pressed', async () => {
    respondWith(planWith())
    await renderWithQuery(<PlanScreen />)

    await userEvent
      .setup()
      .press(
        await screen.findByRole('button', { name: /^Dinner\. Lentil soup/ }),
      )

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/cook/[planId]/[mealId]',
      params: { planId: 'plan-1', mealId: 'meal-1' },
    })
  })

  it('opens the shopping list of the plan', async () => {
    respondWith(planWith())
    await renderWithQuery(<PlanScreen />)

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Shopping list' }))

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/shopping-list/[planId]',
      params: { planId: 'plan-1' },
    })
  })

  it('offers no shopping list for a plan without meals', async () => {
    respondWith(planWith({ meals: [], mealCount: 0 }))

    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Meals without a dish: 4')
    expect(screen.queryByRole('button', { name: 'Shopping list' })).toBeNull()
  })

  it('does not warn about an ordinary plan and shows extra portions only when there are some', async () => {
    respondWith(planWith())
    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Lentil soup')

    expect(screen.queryByText(/is archived/)).toBeNull()
    expect(screen.queryByText(/Extra portions/)).toBeNull()
  })

  it('leaves the number of extra portions to the recipe', async () => {
    respondWith(planWith({ extraPortions: 2 }))

    await renderWithQuery(<PlanScreen />)

    expect(await screen.findByText('Lentil soup')).toBeTruthy()
    expect(screen.queryByText(/Extra portions/)).toBeNull()
  })

  it('says it could not load and tries again on request', async () => {
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(apiError(404, 'PLAN_NOT_FOUND'))
      .mockResolvedValueOnce(apiResult(200, planWith()))
    await renderWithQuery(<PlanScreen />)

    expect(await screen.findByText('Could not load this plan.')).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Lentil soup')).toBeTruthy()
  })

  it('goes back, or to the plans when there is nothing to go back to', async () => {
    respondWith(planWith())
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)
    await screen.findByText('Lentil soup')

    await user.press(screen.getByRole('button', { name: 'Back' }))
    mockCanGoBack.mockReturnValue(false)
    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith('/')
  })

  it('loads the plan again when the app comes back to the foreground', async () => {
    let emitState: (state: AppStateStatus) => void = () => undefined
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, listener) => {
        emitState = listener
        return { remove: jest.fn() }
      })
    respondWith(planWith())
    await renderWithQuery(<PlanScreen />)
    await screen.findByText('Lentil soup')

    respondWith(
      planWith({
        meals: [
          mealWith({ recipe: { ...mealWith().recipe, title: 'Bean stew' } }),
        ],
      }),
    )
    await act(async () => emitState('active'))

    await waitFor(() => expect(screen.getByText('Bean stew')).toBeTruthy())
  })

  describe('replacing dishes', () => {
    it('asks for new dishes of the day without the kept ones', async () => {
      respondWith(planWith())
      const preview = jest.fn().mockResolvedValue(previewWith([]))
      routePost({ [PREVIEW_PATH]: preview })
      const user = userEvent.setup()
      await renderWithQuery(<PlanScreen />)

      await user.press(
        await screen.findByRole('button', { name: 'More for Lentil soup' }),
      )
      await user.press(
        screen.getByRole('menuitem', { name: 'Keep when replacing' }),
      )
      expect(
        screen.getByRole('button', {
          name: /Lentil soup.*Kept when dishes are replaced$/,
        }),
      ).toBeTruthy()
      await user.press(
        screen.getByRole('button', {
          name: /^New dishes for Mon, Dec 7$/,
        }),
      )

      await waitFor(() => expect(preview).toHaveBeenCalledTimes(1))
      expect(preview).toHaveBeenCalledWith({
        params: { path: { id: 'plan-1' } },
        body: {
          revision: 3,
          targetSlots: [
            {
              mealDate: '2026-12-07',
              mealType: 'BREAKFAST',
              excludedCandidateIds: [],
            },
          ],
        },
      })
      expect(
        screen.getByRole('button', {
          name: /Lentil soup.*Kept when dishes are replaced$/,
        }),
      ).toBeTruthy()
    })

    it('shows the picture and the name of each new dish', async () => {
      respondWith(planWith())
      routePost({
        [PREVIEW_PATH]: jest.fn().mockResolvedValue(
          apiResult(200, {
            revision: 3,
            slots: [stewSlot()],
            recipes: [
              {
                ...BEAN_STEW_CANDIDATE.recipe,
                images: [
                  {
                    url: 'https://images.test/stew.webp',
                    width: 320,
                    height: 320,
                  },
                ],
              },
            ],
          }),
        ),
      })
      const user = userEvent.setup()
      await renderWithQuery(<PlanScreen />)

      await user.press(
        await screen.findByRole('button', {
          name: 'New dishes for the whole plan',
        }),
      )

      await screen.findByRole('checkbox', { name: /Bean stew instead/ })
      expect(screen.getByText('instead of Lentil soup')).toBeTruthy()
      expect(
        screen
          .getAllByTestId('catalog-image')
          .some(({ props }) =>
            JSON.stringify(props.source).includes('stew.webp'),
          ),
      ).toBe(true)
    })

    it('applies the chosen changes at the plan revision', async () => {
      respondWith(planWith())
      const select = jest
        .fn()
        .mockResolvedValue(apiResult(200, planWith({ revision: 4 })))
      routePost({
        [PREVIEW_PATH]: jest.fn().mockResolvedValue(previewWith([stewSlot()])),
        [SELECT_MENU_PATH]: select,
      })
      const user = userEvent.setup()
      await renderWithQuery(<PlanScreen />)

      await user.press(
        await screen.findByRole('button', {
          name: 'New dishes for the whole plan',
        }),
      )
      const change = await screen.findByRole('checkbox', {
        name: /Dinner: Bean stew instead of Lentil soup$/,
      })
      expect(change.props.accessibilityState).toMatchObject({ checked: true })
      await user.press(screen.getByRole('button', { name: 'Apply changes: 1' }))

      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith({
          message: 'The plan was updated.',
        }),
      )
      expect(select).toHaveBeenCalledWith({
        params: { path: { id: 'plan-1' } },
        body: {
          revision: 3,
          meals: [
            {
              mealDate: '2026-12-07',
              mealType: 'DINNER',
              candidateId: 'version-2',
            },
          ],
        },
      })
    })

    it('applies nothing once every change is unticked', async () => {
      respondWith(planWith())
      routePost({
        [PREVIEW_PATH]: jest.fn().mockResolvedValue(previewWith([stewSlot()])),
      })
      const user = userEvent.setup()
      await renderWithQuery(<PlanScreen />)

      await user.press(
        await screen.findByRole('button', {
          name: 'New dishes for the whole plan',
        }),
      )
      await user.press(
        await screen.findByRole('checkbox', {
          name: /Bean stew instead of Lentil soup$/,
        }),
      )

      expect(
        screen.getByRole('button', { name: 'Apply changes: 0' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: true })
    })

    it('asks again without the dishes it already showed', async () => {
      respondWith(planWith())
      const preview = jest.fn().mockResolvedValue(previewWith([stewSlot()]))
      routePost({ [PREVIEW_PATH]: preview })
      const user = userEvent.setup()
      await renderWithQuery(<PlanScreen />)

      await user.press(
        await screen.findByRole('button', {
          name: 'New dishes for the whole plan',
        }),
      )
      await screen.findByRole('checkbox', {
        name: /Bean stew instead of Lentil soup$/,
      })
      await user.press(
        screen.getByRole('button', { name: 'Show other dishes' }),
      )

      await waitFor(() => expect(preview).toHaveBeenCalledTimes(2))
      expect(preview.mock.lastCall?.[0].body.targetSlots).toContainEqual({
        mealDate: '2026-12-07',
        mealType: 'DINNER',
        excludedCandidateIds: ['version-2'],
      })
    })

    it('reloads the plan before asking again after a conflict', async () => {
      respondWith(planWith())
      const preview = jest
        .fn()
        .mockResolvedValueOnce(apiError(409, 'PLAN_REVISION_CONFLICT'))
        .mockResolvedValue(previewWith([stewSlot()]))
      routePost({ [PREVIEW_PATH]: preview })
      const user = userEvent.setup()
      await renderWithQuery(<PlanScreen />)
      await user.press(
        await screen.findByRole('button', {
          name: 'New dishes for the whole plan',
        }),
      )
      respondWith(planWith({ revision: 5 }))

      await user.press(await screen.findByRole('button', { name: 'Try again' }))

      await waitFor(() =>
        expect(preview.mock.lastCall?.[0].body.revision).toBe(5),
      )
      expect(
        await screen.findByRole('checkbox', { name: /Bean stew instead/ }),
      ).toBeTruthy()
    })

    it('says why a slot has no new dish and that the dish stays', async () => {
      respondWith(planWith())
      routePost({
        [PREVIEW_PATH]: jest.fn().mockResolvedValue(
          previewWith([
            {
              mealDate: '2026-12-07',
              mealType: 'DINNER',
              status: 'UNFILLED',
              reason: 'NO_NEW_RECIPE',
            },
          ]),
        ),
      })
      const user = userEvent.setup()
      await renderWithQuery(<PlanScreen />)

      await user.press(
        await screen.findByRole('button', {
          name: 'New dishes for the whole plan',
        }),
      )

      expect(
        await screen.findByText(
          'Every other dish that fits was already shown.',
        ),
      ).toBeTruthy()
      expect(screen.getByText('Lentil soup stays.')).toBeTruthy()
    })
  })
})
