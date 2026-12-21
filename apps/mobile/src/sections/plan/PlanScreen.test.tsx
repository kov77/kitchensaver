import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'

import { apiClient } from '@/api/apiClient'
import type { PlanDetail, PlanMeal } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { PlanScreen } from './PlanScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockPush = jest.fn()
const mockCanGoBack = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn() },
}))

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
    archivedAt: null,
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
    if (path === '/api/v1/favorites/ids')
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

describe('PlanScreen', () => {
  it('asks for the plan that is in the address', async () => {
    respondWith(planWith())

    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Lentil soup')
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' } },
    })
  })

  it('shows one day at a time, also a day without a meal', async () => {
    respondWith(planWith())
    await renderWithQuery(<PlanScreen />)

    const monday = await screen.findByRole('radio', {
      name: /^Monday,? 7 December$/,
    })
    expect(monday.props.accessibilityState).toMatchObject({ checked: true })
    expect(screen.getByText('Lentil soup')).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('radio', { name: /^Tuesday,? 8 December$/ }))

    expect(screen.getByText('No meal chosen for this day.')).toBeTruthy()
    expect(screen.queryByText('Lentil soup')).toBeNull()
  })

  it('swaps one meal of a saved plan with the plan revision', async () => {
    respondWith(planWith())
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(200, planWith({ revision: 4 })))
    const user = userEvent.setup()
    await renderWithQuery(<PlanScreen />)

    await user.press(
      await screen.findByRole('button', { name: 'Other dishes for Dinner' }),
    )
    await user.press(await screen.findByRole('button', { name: /^Bean stew/ }))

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

  it('offers no swap in an archived plan', async () => {
    respondWith(planWith({ status: 'ARCHIVED' }))
    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Lentil soup')

    expect(
      screen.queryByRole('button', { name: 'Other dishes for Dinner' }),
    ).toBeNull()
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

  it('uses the label as the title and keeps the dates and the state under it', async () => {
    respondWith(planWith({ label: 'Week 50' }))

    await renderWithQuery(<PlanScreen />)

    expect(await screen.findByText('Week 50')).toBeTruthy()
    expect(
      screen.getByText('7 December 2026 – 8 December 2026 · Saved'),
    ).toBeTruthy()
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

    await screen.findByText('No meal chosen for this day.')
    expect(screen.queryByRole('button', { name: 'Shopping list' })).toBeNull()
  })

  it('warns that an archived plan is not checked against the profiles', async () => {
    respondWith(planWith({ status: 'ARCHIVED' }))

    await renderWithQuery(<PlanScreen />)

    expect(
      await screen.findByText(
        'This plan is archived. Its meals are not checked against the profiles.',
      ),
    ).toBeTruthy()
  })

  it('does not warn about an ordinary plan and shows extra portions only when there are some', async () => {
    respondWith(planWith())
    await renderWithQuery(<PlanScreen />)

    await screen.findByText('Lentil soup')

    expect(screen.queryByText(/is archived/)).toBeNull()
    expect(screen.queryByText(/Extra portions/)).toBeNull()
  })

  it('tells the number of extra portions', async () => {
    respondWith(planWith({ extraPortions: 2 }))

    await renderWithQuery(<PlanScreen />)

    expect(await screen.findByText('Extra portions: 2')).toBeTruthy()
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
})
