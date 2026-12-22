import { screen, userEvent } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type {
  ShoppingList,
  ShoppingListItem,
  ShoppingListMeal,
} from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { ShoppingListScreen } from './ShoppingListScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockPush = jest.fn()
const mockCanGoBack = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn() },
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

function mealWith(changes: Partial<ShoppingListMeal> = {}): ShoppingListMeal {
  return {
    mealId: 'meal-1',
    mealDate: '2026-12-07',
    mealType: 'DINNER',
    title: 'Lentil soup',
    instructionsWithheld: false,
    review: { required: false, reasons: [], warnings: [], checkedAt: null },
    ...changes,
  }
}

function reviewMeal(changes: Partial<ShoppingListMeal> = {}) {
  return mealWith({
    review: {
      required: true,
      reasons: [{ code: 'BLOCKED_BY_RESTRICTION', personId: 'person-1' }],
      warnings: [],
      checkedAt: '2026-12-07T10:00:00.000Z',
    },
    ...changes,
  })
}

function itemWith(changes: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return {
    foodKey: 'rice',
    images: [],
    form: 'RAW',
    name: 'Rice',
    department: 'GRAINS_PASTA_LEGUMES',
    requiredG: 250,
    optionalG: 0,
    unmeasured: false,
    mealIds: ['meal-1'],
    reviewMealIds: [],
    contributions: [
      { mealId: 'meal-1', requiredG: 250, optionalG: 0, unmeasured: false },
    ],
    mark: null,
    ...changes,
  }
}

function respondWith(list: Partial<ShoppingList>) {
  jest.mocked(apiClient.GET).mockResolvedValue(
    apiResult(200, {
      revision: 2,
      meals: [mealWith()],
      items: [],
      manualItems: [],
      ...list,
    }),
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  mockCanGoBack.mockReturnValue(true)
})

describe('ShoppingListScreen', () => {
  it('asks for the shopping list of the plan in the address', async () => {
    respondWith({ items: [itemWith()] })

    await renderWithQuery(<ShoppingListScreen />)

    await screen.findByText('Rice · raw')
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/shopping-list',
      { params: { path: { id: 'plan-1' } } },
    )
  })

  it('says that food already at home is not subtracted yet', async () => {
    respondWith({ items: [itemWith()] })

    await renderWithQuery(<ShoppingListScreen />)

    expect(
      await screen.findByText(
        'Everything the chosen meals need. Food you already have is not subtracted yet.',
      ),
    ).toBeTruthy()
  })

  it('shows the picture of a food only when the server has one', async () => {
    respondWith({
      items: [
        itemWith({
          images: [
            {
              url: 'https://images.example.test/catalog/v1/x-288.webp',
              width: 288,
              height: 288,
            },
          ],
        }),
        itemWith({ foodKey: 'lentils', name: 'Lentils' }),
      ],
    })

    await renderWithQuery(<ShoppingListScreen />)

    await screen.findByText('Rice · raw')
    expect(screen.getAllByTestId('catalog-image')).toHaveLength(1)
    expect(screen.getAllByTestId('catalog-image-placeholder')).toHaveLength(1)
  })

  it('shows the food with its state and the grams it needs', async () => {
    respondWith({
      items: [
        itemWith(),
        itemWith({
          foodKey: 'lentils',
          form: 'CANNED_DRAINED',
          name: 'Lentils',
          requiredG: 400.5,
        }),
      ],
    })

    await renderWithQuery(<ShoppingListScreen />)

    expect(await screen.findByText('Rice · raw')).toBeTruthy()
    expect(screen.getByText('250 g')).toBeTruthy()
    expect(screen.getByText('Lentils · canned, drained')).toBeTruthy()
    expect(screen.getByText('400.5 g')).toBeTruthy()
  })

  it('keeps raw and cooked forms of one food as two lines', async () => {
    respondWith({
      items: [itemWith(), itemWith({ form: 'COOKED', requiredG: 100 })],
    })

    await renderWithQuery(<ShoppingListScreen />)

    expect(await screen.findByText('Rice · raw')).toBeTruthy()
    expect(screen.getByText('Rice · cooked')).toBeTruthy()
  })

  it('shows optional grams apart from the required ones', async () => {
    respondWith({
      items: [
        itemWith({ requiredG: 250, optionalG: 20 }),
        itemWith({
          foodKey: 'parsley',
          name: 'Parsley',
          requiredG: 0,
          optionalG: 10,
        }),
      ],
    })

    await renderWithQuery(<ShoppingListScreen />)

    expect(await screen.findByText('250 g + 20 g optional')).toBeTruthy()
    expect(screen.getByText('10 g optional')).toBeTruthy()
    expect(screen.queryByText('0 g')).toBeNull()
  })

  it('never shows an amount that could not be measured as zero grams', async () => {
    respondWith({
      items: [
        itemWith({
          foodKey: 'salt',
          name: 'Salt',
          requiredG: 0,
          unmeasured: true,
        }),
      ],
    })

    await renderWithQuery(<ShoppingListScreen />)

    expect(await screen.findByText('Salt · raw')).toBeTruthy()
    expect(screen.getByText('Check the recipe for the amount.')).toBeTruthy()
    expect(screen.queryByText(/0 g/)).toBeNull()
  })

  it('shows no warning when every meal is clear', async () => {
    respondWith({ items: [itemWith()] })

    await renderWithQuery(<ShoppingListScreen />)

    await screen.findByText('Rice · raw')
    expect(screen.queryByText('Check these meals first')).toBeNull()
    expect(screen.queryByText(/Check first/)).toBeNull()
  })

  it('warns about the meals to review and marks the food that belongs to them', async () => {
    respondWith({
      meals: [
        mealWith(),
        reviewMeal({ mealId: 'meal-2', mealDate: '2026-12-08' }),
      ],
      items: [
        itemWith({ mealIds: ['meal-1', 'meal-2'], reviewMealIds: ['meal-2'] }),
        itemWith({ foodKey: 'oil', name: 'Oil', mealIds: ['meal-1'] }),
      ],
    })

    await renderWithQuery(<ShoppingListScreen />)

    expect(await screen.findByText('Check these meals first')).toBeTruthy()
    expect(
      screen.getByText(/Food marked below is not a safe recommendation to buy/),
    ).toBeTruthy()
    expect(screen.getByText(/^Check first: Tue, Dec 8, Dinner$/)).toBeTruthy()
    expect(screen.getAllByText(/^Check first:/)).toHaveLength(1)
  })

  it('opens the meal to review in Cook Mode', async () => {
    respondWith({
      meals: [reviewMeal({ mealId: 'meal-2' })],
      items: [itemWith({ mealIds: ['meal-2'], reviewMealIds: ['meal-2'] })],
    })
    await renderWithQuery(<ShoppingListScreen />)

    await userEvent.setup().press(
      await screen.findByRole('button', {
        name: /^Mon, Dec 7, Dinner/,
      }),
    )

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/cook/[planId]/[mealId]',
      params: { planId: 'plan-1', mealId: 'meal-2' },
    })
  })

  it('says when a recipe was withdrawn for safety', async () => {
    respondWith({
      meals: [reviewMeal({ instructionsWithheld: true })],
      items: [itemWith({ reviewMealIds: ['meal-1'] })],
    })

    await renderWithQuery(<ShoppingListScreen />)

    expect(await screen.findByText('Recipe withdrawn for safety')).toBeTruthy()
  })

  it('says there is nothing to buy when no meal is chosen', async () => {
    respondWith({ meals: [], items: [] })

    await renderWithQuery(<ShoppingListScreen />)

    expect(
      await screen.findByText(
        'No meals chosen yet, so there is nothing to buy.',
      ),
    ).toBeTruthy()
  })

  it('says it could not load and tries again on request', async () => {
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(apiError(404, 'PLAN_NOT_FOUND'))
      .mockResolvedValueOnce(
        apiResult(200, {
          revision: 1,
          meals: [mealWith()],
          items: [itemWith()],
        }),
      )
    await renderWithQuery(<ShoppingListScreen />)

    expect(
      await screen.findByText('Could not load the shopping list.'),
    ).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Rice · raw')).toBeTruthy()
  })

  it('goes back, or to its plan when there is nothing to go back to', async () => {
    respondWith({ items: [itemWith()] })
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)
    await screen.findByText('Rice · raw')

    await user.press(screen.getByRole('button', { name: 'Back' }))
    mockCanGoBack.mockReturnValue(false)
    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/plan/[planId]',
      params: { planId: 'plan-1' },
    })
  })
})
