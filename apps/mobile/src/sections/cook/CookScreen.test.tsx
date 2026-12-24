import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'

import { apiClient } from '@/api/apiClient'
import type { PlanMealDetail } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { CookScreen } from './CookScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockCanGoBack = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn(), DELETE: jest.fn() },
}))

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ planId: 'plan-1', mealId: 'meal-1' }),
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
  }),
}))

const PORTION: PlanMealDetail['portions'][number] = {
  personId: 'person-1',
  name: 'Max',
  factor: 1.5,
  kcal: 700,
  targetKcal: 720,
  deviationRatio: -0.03,
  bound: null,
  proteinG: 45,
  fatG: 22.5,
  carbsG: 75,
  check: {
    status: 'CHECKED',
    verdict: 'NO_KNOWN_CONFLICT',
    badge: {
      allergens: ['MILK'],
      mayContainAllergens: [],
      possibleAllergens: [],
      unverifiedIngredientIds: [],
    },
  },
}

const MEAL: PlanMealDetail = {
  id: 'meal-1',
  planId: 'plan-1',
  planStatus: 'SAVED',
  planRevision: 3,
  mealDate: '2026-12-07',
  mealType: 'DINNER',
  status: 'PLANNED',
  recipeMark: null,
  recipe: {
    images: [],
    recipeId: 'recipe-1',
    recipeVersionId: 'version-1',
    slug: 'lemon-chicken',
    version: 1,
    status: 'PUBLISHED',
    title: 'Lemon chicken',
    summary: 'A quick dinner.',
    cuisine: 'Mediterranean',
    difficulty: 1,
    servings: 2,
    activeMinutes: 15,
    unattendedMinutes: 10,
    totalMinutes: 25,
    isVegetarian: false,
    isVegan: false,
  },
  servingsNeeded: 3,
  extraPortions: 1,
  scale: 1.5,
  portions: [PORTION],
  ingredients: [
    {
      images: [],
      localId: 'ingredient-0',
      foodKey: 'rice',
      foodRevision: 1,
      name: 'Rice',
      role: 'MAIN',
      required: true,
      form: 'RAW',
      totalGrams: 150,
      displayAmount: 0.75,
      displayUnit: 'cup',
      source: {
        kind: 'USDA_FDC',
        description: 'Rice',
        retrievedOn: '2026-11-28',
        url: null,
        isEstimate: false,
      },
      safety: null,
    },
    {
      images: [],
      localId: 'ingredient-1',
      foodKey: 'chicken',
      foodRevision: 1,
      name: 'Chicken',
      role: 'SIDE',
      required: false,
      form: 'RAW',
      totalGrams: 225,
      displayAmount: null,
      displayUnit: null,
      source: {
        kind: 'USDA_FDC',
        description: 'Chicken',
        retrievedOn: '2026-11-28',
        url: null,
        isEstimate: true,
      },
      safety: {
        productClass: 'poultry',
        minInternalTempF: 165,
        restMinutes: 0,
        sourceName: 'USDA FSIS',
      },
    },
  ],
  instructionsWithheld: false,
  steps: [
    {
      images: [],
      n: 1,
      phase: 'PREP',
      attended: true,
      durationMinutes: 5,
      text: 'Chop everything.',
      ingredientIds: ['ingredient-0'],
    },
    {
      images: [],
      n: 2,
      phase: 'COOK',
      attended: false,
      durationMinutes: 20,
      text: 'Cook it through.',
      ingredientIds: ['ingredient-1'],
    },
  ],
  nutrition: {
    perServing: { kcal: 500, proteinG: 30, fatG: 15, carbsG: 50 },
    provenance: {
      method: 'RECIPE_COMPUTED',
      missingValueCount: 0,
      energyDifferenceRatio: null,
      estimatedIngredientIds: ['ingredient-1'],
      portionEngineVersion: 1,
    },
  },
  review: {
    required: false,
    reasons: [],
    warnings: ['EXTRA_PORTIONS_NOT_CHECKED'],
    checkedAt: '2026-12-07T18:00:00.000Z',
  },
}

function withChanges(changes: Partial<PlanMealDetail>) {
  return apiResult(200, { ...MEAL, ...changes })
}

let emitAppState: (state: AppStateStatus) => void = () => undefined

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(apiClient.GET).mockResolvedValue(apiResult(200, MEAL))
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, listener) => {
      emitAppState = listener
      return { remove: jest.fn() }
    })
})

describe('CookScreen', () => {
  it('shows the meal with its portions, quantities, steps and nutrition', async () => {
    await renderWithQuery(<CookScreen />)

    expect(await screen.findByText('Lemon chicken')).toBeOnTheScreen()
    expect(
      screen.getByText(
        /^Mediterranean · 25 min in total · .*Servings to cook: 3/,
      ),
    ).toBeOnTheScreen()
    expect(screen.getByText('1.5× portion, 700 of 720 kcal')).toBeOnTheScreen()
    expect(
      screen.getByText('Protein 45 g · Fat 22.5 g · Carbs 75 g'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Rice: 0.75 cup (150 g)')).toBeOnTheScreen()
    expect(screen.getByText('Chicken: 225 g (optional)')).toBeOnTheScreen()
    expect(screen.getByText('Step 1 of 2')).toBeOnTheScreen()
    expect(screen.getByText('Chop everything.')).toBeOnTheScreen()
    expect(screen.queryByText('Cook it through.')).not.toBeOnTheScreen()
    expect(
      screen.getAllByText('Cook Chicken to at least 165 °F inside.'),
    ).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Previous step' })).toBeDisabled()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Next step' }))
    expect(screen.getByText('Step 2 of 2')).toBeOnTheScreen()
    expect(screen.getByText('Cook it through.')).toBeOnTheScreen()
    expect(
      screen.getAllByText('Cook Chicken to at least 165 °F inside.'),
    ).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Next step' })).toBeDisabled()
    expect(
      screen.getByText(
        'Per serving: 500 kcal · Protein 30 g · Fat 15 g · Carbs 50 g',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Calculated from the ingredients of the recipe.'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Some ingredient values are estimates from similar products.',
      ),
    ).toBeOnTheScreen()
  })

  it('names the allergens in one link, keeps the notes behind it and never calls the meal safe', async () => {
    const user = userEvent.setup()
    await renderWithQuery(<CookScreen />)
    const extraNote =
      'Extra portions are plain portions and are not checked for allergens.'

    const link = await screen.findByRole('button', {
      name: 'Contains: Milk · Notes: 1 · details',
    })
    expect(screen.queryByText(extraNote)).not.toBeOnTheScreen()
    expect(
      screen.getByText(
        'No known conflict with the profiles. This is not a guarantee, always check the labels.',
      ),
    ).toBeOnTheScreen()
    await user.press(link)
    expect(screen.getByText('Contains: Milk')).toBeOnTheScreen()
    expect(screen.getByText(extraNote)).toBeOnTheScreen()
    expect(screen.queryByText(/safe/i)).not.toBeOnTheScreen()
  })

  it('shows the reasons and hides the steps when a review is required', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        review: {
          required: true,
          reasons: [
            { code: 'BLOCKED_BY_RESTRICTION', personId: 'person-1' },
            { code: 'RECIPE_NOT_PUBLISHED', personId: null },
          ],
          warnings: [],
          checkedAt: '2026-12-07T18:00:00.000Z',
        },
      }),
    )
    await renderWithQuery(<CookScreen />)

    expect(await screen.findByText('Check before cooking')).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Max has a restriction that conflicts with this recipe.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('This version of the recipe was withdrawn.'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('The steps are hidden until the check is cleared.'),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Chop everything.')).not.toBeOnTheScreen()
    expect(
      screen.queryByText(/No known conflict with the profiles/),
    ).not.toBeOnTheScreen()
  })

  it('hides the steps when the app returns and the server now asks for a review', async () => {
    await renderWithQuery(<CookScreen />)
    expect(await screen.findByText('Chop everything.')).toBeOnTheScreen()
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        review: {
          required: true,
          reasons: [{ code: 'BLOCKED_BY_RESTRICTION', personId: 'person-1' }],
          warnings: [],
          checkedAt: '2026-12-07T19:00:00.000Z',
        },
      }),
    )

    await act(async () => emitAppState('active'))

    expect(await screen.findByText('Check before cooking')).toBeOnTheScreen()
    expect(screen.queryByText('Chop everything.')).not.toBeOnTheScreen()
  })

  it('shows a failure instead of the old meal when the refresh fails', async () => {
    await renderWithQuery(<CookScreen />)
    expect(await screen.findByText('Chop everything.')).toBeOnTheScreen()
    jest
      .mocked(apiClient.GET)
      .mockResolvedValue(apiError(500, 'INTERNAL_ERROR'))

    await act(async () => emitAppState('active'))

    expect(
      await screen.findByText('Could not load this meal.'),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Chop everything.')).not.toBeOnTheScreen()
  })

  it('names an unverified ingredient when nobody can be checked', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        review: {
          required: true,
          reasons: [{ code: 'NEEDS_VERIFICATION', personId: null }],
          warnings: ['NO_RESTRICTIONS_CHECKED'],
          checkedAt: '2026-12-07T18:00:00.000Z',
        },
      }),
    )
    await renderWithQuery(<CookScreen />)

    expect(
      await screen.findByText(
        'Some ingredients are not verified for allergens.',
      ),
    ).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: /details$/ }))
    expect(
      screen.getByText('There were no allergies or exclusions to check.'),
    ).toBeOnTheScreen()
  })

  it('explains why the steps are withheld for a withdrawn recipe', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        instructionsWithheld: true,
        steps: [],
        review: {
          required: true,
          reasons: [{ code: 'RECIPE_NOT_PUBLISHED', personId: null }],
          warnings: [],
          checkedAt: null,
        },
      }),
    )
    await renderWithQuery(<CookScreen />)

    expect(
      await screen.findByText(
        'The steps are hidden because this recipe was withdrawn.',
      ),
    ).toBeOnTheScreen()
  })

  it('counts a person who was not checked next to the allergens of another', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        portions: [
          PORTION,
          {
            ...PORTION,
            personId: 'person-2',
            name: 'Ann',
            check: { status: 'NOT_CHECKED', verdict: null, badge: null },
          },
        ],
      }),
    )
    await renderWithQuery(<CookScreen />)

    const link = await screen.findByRole('button', {
      name: 'Contains: Milk · Notes: 2 · details',
    })
    await userEvent.setup().press(link)
    expect(
      screen.getByText('Ann: not checked against the profile.'),
    ).toBeOnTheScreen()
  })

  it('says when a portion was not checked against the profile', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        portions: [
          {
            ...PORTION,
            check: { status: 'NOT_CHECKED', verdict: null, badge: null },
          },
        ],
      }),
    )
    await renderWithQuery(<CookScreen />)

    const link = await screen.findByRole('button', {
      name: 'Notes: 2 · details',
    })
    expect(screen.queryByText(/Contains/)).not.toBeOnTheScreen()
    await userEvent.setup().press(link)
    expect(
      screen.getByText('Max: not checked against the profile.'),
    ).toBeOnTheScreen()
  })

  it('shows the internal temperature next to the ingredient even when no step names it', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        steps: [
          {
            images: [],
            n: 1,
            phase: 'COOK',
            attended: true,
            durationMinutes: 5,
            text: 'Cook it through.',
            ingredientIds: [],
          },
        ],
      }),
    )
    await renderWithQuery(<CookScreen />)

    expect(
      await screen.findByText('Cook Chicken to at least 165 °F inside.'),
    ).toBeOnTheScreen()
  })

  it('does not say there is no known conflict when nobody could be checked', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        portions: [],
        review: {
          required: false,
          reasons: [],
          warnings: ['NO_RESTRICTIONS_CHECKED'],
          checkedAt: '2026-12-07T18:00:00.000Z',
        },
      }),
    )
    await renderWithQuery(<CookScreen />)

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Notes: 1 · details' }))
    expect(
      screen.getByText('There were no allergies or exclusions to check.'),
    ).toBeOnTheScreen()
    expect(
      screen.queryByRole('button', { name: 'About this screen' }),
    ).not.toBeOnTheScreen()
  })

  it('can be left while the meal is loading', async () => {
    const user = userEvent.setup()
    mockCanGoBack.mockReturnValue(true)
    jest.mocked(apiClient.GET).mockReturnValue(new Promise(() => undefined))
    await renderWithQuery(<CookScreen />)

    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('has no nutrition line when the recipe has no values', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(
      withChanges({
        nutrition: {
          perServing: null,
          provenance: {
            method: 'UNAVAILABLE',
            missingValueCount: null,
            energyDifferenceRatio: null,
            estimatedIngredientIds: [],
            portionEngineVersion: 1,
          },
        },
      }),
    )
    await renderWithQuery(<CookScreen />)

    expect(
      await screen.findByText(
        'Nutrition values are not available for this recipe.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/Per serving/)).not.toBeOnTheScreen()
  })

  it('adds the recipe to the favorites and shows the new state', async () => {
    const user = userEvent.setup()
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(apiResult(200, MEAL))
      .mockResolvedValue(withChanges({ recipeMark: 'FAVORITE' }))
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    await renderWithQuery(<CookScreen />)

    await user.press(await screen.findByText('Add to favorites'))

    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/favorites', {
      body: { recipeId: 'recipe-1' },
    })
    expect(await screen.findByText('Remove from favorites')).toBeOnTheScreen()
  })

  it('removes a favorite with a delete request', async () => {
    const user = userEvent.setup()
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(withChanges({ recipeMark: 'FAVORITE' }))
      .mockResolvedValue(apiResult(200, MEAL))
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    await renderWithQuery(<CookScreen />)

    await user.press(await screen.findByText('Remove from favorites'))

    expect(apiClient.DELETE).toHaveBeenCalledWith(
      '/api/v1/favorites/{recipeId}',
      { params: { path: { recipeId: 'recipe-1' } } },
    )
    expect(await screen.findByText('Add to favorites')).toBeOnTheScreen()
  })

  it('marks the recipe as not for me and can undo it', async () => {
    const user = userEvent.setup()
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(apiResult(200, MEAL))
      .mockResolvedValue(withChanges({ recipeMark: 'NOT_FOR_ME' }))
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    await renderWithQuery(<CookScreen />)

    await user.press(await screen.findByText('Not for me'))

    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/disliked-recipes', {
      body: { recipeId: 'recipe-1' },
    })
    expect(await screen.findByText('Undo not for me')).toBeOnTheScreen()
  })

  it('shows a failed mark and keeps the buttons usable', async () => {
    const user = userEvent.setup()
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiError(404, 'RECIPE_NOT_FOUND'))
    await renderWithQuery(<CookScreen />)

    await user.press(await screen.findByText('Add to favorites'))

    expect(
      await screen.findByText('This recipe is no longer available.'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Add to favorites')).toBeOnTheScreen()
  })

  it('shows a failure with a retry when the meal cannot be loaded', async () => {
    const user = userEvent.setup()
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(apiError(500, 'INTERNAL_ERROR'))
      .mockResolvedValue(apiResult(200, MEAL))
    await renderWithQuery(<CookScreen />)

    expect(
      await screen.findByText('Could not load this meal.'),
    ).toBeOnTheScreen()
    await user.press(screen.getByText('Try again'))

    expect(await screen.findByText('Lemon chicken')).toBeOnTheScreen()
  })

  it('leaves through Done', async () => {
    const user = userEvent.setup()
    mockCanGoBack.mockReturnValue(true)
    await renderWithQuery(<CookScreen />)
    await screen.findByText('Lemon chicken')

    await user.press(screen.getByText('Done'))

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
  })

  it('goes to its plan when there is nothing to go back to', async () => {
    const user = userEvent.setup()
    mockCanGoBack.mockReturnValue(false)
    await renderWithQuery(<CookScreen />)
    await screen.findByText('Lemon chicken')

    await user.press(screen.getByText('Done'))

    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/plan/[planId]',
      params: { planId: 'plan-1' },
    })
  })
})
