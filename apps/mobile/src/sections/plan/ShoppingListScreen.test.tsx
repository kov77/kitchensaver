import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type {
  ShoppingItemMark,
  ShoppingList,
  ShoppingListItem,
  ShoppingListMeal,
  ShoppingManualItem,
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
  apiClient: { GET: jest.fn(), PUT: jest.fn(), DELETE: jest.fn() },
}))

jest.mock('expo-crypto', () => ({ randomUUID: () => 'item-new' }))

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
    labelCheckMealIds: [],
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

  it('explains the list from the info button', async () => {
    respondWith({ items: [itemWith()] })
    await renderWithQuery(<ShoppingListScreen />)

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'About this screen' }))

    expect(
      screen.getByText(
        'Everything the chosen meals need. Mark what you bought or already have.',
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

  it('asks for the label only of the food a meal waits for and opens its form', async () => {
    respondWith({
      meals: [reviewMeal()],
      items: [
        itemWith({
          foodKey: 'food:pesto',
          name: 'Pesto',
          reviewMealIds: ['meal-1'],
          labelCheckMealIds: ['meal-1'],
        }),
        itemWith({ reviewMealIds: ['meal-1'] }),
      ],
    })
    await renderWithQuery(<ShoppingListScreen />)

    await userEvent.setup().press(
      await screen.findByRole('button', {
        name: 'Check the label of Pesto',
      }),
    )

    expect(
      screen.getAllByText(
        'Its allergens depend on the brand. Check the label of the product you buy.',
      ),
    ).toHaveLength(1)
    expect(
      screen.queryByRole('button', { name: 'Check the label of Rice' }),
    ).toBeNull()
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/confirm-product/[foodKey]',
      params: { foodKey: 'food:pesto' },
    })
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
          manualItems: [],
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

function markWith(changes: Partial<ShoppingItemMark> = {}): ShoppingItemMark {
  return {
    state: 'COLLECTED',
    requiredG: 250,
    optionalG: 0,
    markedAt: '2026-12-22T10:00:00.000Z',
    revision: 2,
    moreRequiredG: 0,
    moreOptionalG: 0,
    ...changes,
  }
}

function ownItem(
  changes: Partial<ShoppingManualItem> = {},
): ShoppingManualItem {
  return {
    id: 'item-1',
    name: 'Paper towels',
    quantity: '2 packs',
    collected: false,
    revision: 1,
    createdAt: '2026-12-22T10:00:00.000Z',
    ...changes,
  }
}

const MARK_PATH = '/api/v1/plans/{id}/shopping-marks/{foodKey}/{form}'
const ITEM_PATH = '/api/v1/plans/{id}/shopping-items/{itemId}'

function deferredAnswer() {
  const answer: { send: (result: never) => void } = { send: () => undefined }
  const promise = new Promise<never>((resolve) => {
    answer.send = resolve
  })
  return { answer, promise }
}

describe('ShoppingListScreen marks', () => {
  it('groups the food to buy by store section in a fixed order', async () => {
    respondWith({
      items: [
        itemWith({ foodKey: 'oil', name: 'Olive oil', department: 'PANTRY' }),
        itemWith({ foodKey: 'pear', name: 'Pear', department: 'PRODUCE' }),
      ],
    })
    await renderWithQuery(<ShoppingListScreen />)
    await screen.findByRole('header', { name: 'Pantry' })

    const headers = screen.getAllByRole('header')

    expect(headers.map(({ props }) => props.children)).toEqual(
      expect.arrayContaining(['Fruit and vegetables', 'Pantry']),
    )
    expect(
      headers.findIndex(
        ({ props }) => props.children === 'Fruit and vegetables',
      ),
    ).toBeLessThan(
      headers.findIndex(({ props }) => props.children === 'Pantry'),
    )
  })

  it('shows one store section at a time from its tab and own items on their tab', async () => {
    respondWith({
      items: [
        itemWith({ foodKey: 'oil', name: 'Olive oil', department: 'PANTRY' }),
        itemWith({ foodKey: 'pear', name: 'Pear', department: 'PRODUCE' }),
      ],
      manualItems: [
        {
          id: 'item-1',
          name: 'Paper towels',
          quantity: null,
          collected: false,
          revision: 1,
          createdAt: '2026-12-22T10:00:00.000Z',
        },
      ],
    })
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)
    expect(await screen.findByText('Olive oil · raw')).toBeTruthy()
    expect(
      screen.getAllByRole('radio').map(({ props }) => props.accessibilityLabel),
    ).toEqual(['All', 'Fruit and vegetables', 'Pantry', 'My items'])

    await user.press(screen.getByRole('radio', { name: 'Pantry' }))

    expect(screen.getByText('Olive oil · raw')).toBeTruthy()
    expect(screen.queryByText('Pear · raw')).toBeNull()
    expect(screen.queryByText('Paper towels')).toBeNull()

    await user.press(screen.getByRole('radio', { name: 'My items' }))

    expect(screen.getByText('Paper towels')).toBeTruthy()
    expect(screen.queryByText('Olive oil · raw')).toBeNull()
  })

  it('marks a food as bought with the amount shown and keeps the spinner until the list is fresh', async () => {
    respondWith({ items: [itemWith()] })
    const { answer, promise } = deferredAnswer()
    jest.mocked(apiClient.PUT).mockReturnValue(promise)
    await renderWithQuery(<ShoppingListScreen />)

    await userEvent.setup().press(
      await screen.findByRole('button', {
        name: 'Mark Rice · raw as bought',
      }),
    )

    expect(
      screen.getByRole('button', {
        name: 'Mark Rice · raw as bought',
        busy: true,
      }),
    ).toBeTruthy()
    expect(apiClient.PUT).toHaveBeenCalledWith(MARK_PATH, {
      params: { path: { id: 'plan-1', foodKey: 'rice', form: 'RAW' } },
      body: {
        state: 'COLLECTED',
        requiredG: 250,
        optionalG: 0,
        revision: null,
      },
    })
    respondWith({ items: [itemWith({ mark: markWith() })] })
    answer.send(apiResult(200, {}))
    expect(await screen.findByText('Bought · 1')).toBeTruthy()
  })

  it('moves bought food into a folded section and puts it back at its revision', async () => {
    respondWith({ items: [itemWith({ mark: markWith() })] })
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)
    expect(screen.queryByText('Rice · raw')).toBeNull()

    const header = await screen.findByRole('button', { name: 'Bought · 1' })
    expect(header).toHaveProp('accessibilityState', { expanded: false })
    await user.press(header)
    expect(header).toHaveProp('accessibilityState', { expanded: true })
    await user.press(
      screen.getByRole('button', { name: 'Put Rice · raw back on the list' }),
    )

    expect(apiClient.DELETE).toHaveBeenCalledWith(MARK_PATH, {
      params: {
        path: { id: 'plan-1', foodKey: 'rice', form: 'RAW' },
        query: { revision: 2 },
      },
    })
  })

  it('asks to check the rest when the plan now needs more than was bought', async () => {
    respondWith({
      items: [
        itemWith({
          requiredG: 350,
          mark: markWith({ requiredG: 200, moreRequiredG: 150 }),
        }),
      ],
    })
    jest.mocked(apiClient.PUT).mockResolvedValue(apiResult(200, {}))
    await renderWithQuery(<ShoppingListScreen />)

    expect(
      await screen.findByText('Bought 200 g, 150 g more needed.'),
    ).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'I have enough' }))

    expect(apiClient.PUT).toHaveBeenCalledWith(MARK_PATH, {
      params: { path: { id: 'plan-1', foodKey: 'rice', form: 'RAW' } },
      body: { state: 'COLLECTED', requiredG: 350, optionalG: 0, revision: 2 },
    })
  })

  it('offers to mark a food that fell short as bought with the new amount', async () => {
    respondWith({
      items: [
        itemWith({
          requiredG: 350,
          mark: markWith({ requiredG: 200, moreRequiredG: 150 }),
        }),
      ],
    })
    jest.mocked(apiClient.PUT).mockResolvedValue(apiResult(200, {}))
    await renderWithQuery(<ShoppingListScreen />)

    await userEvent.setup().press(
      await screen.findByRole('button', {
        name: 'Mark Rice · raw as bought',
      }),
    )

    expect(apiClient.PUT).toHaveBeenCalledWith(MARK_PATH, {
      params: { path: { id: 'plan-1', foodKey: 'rice', form: 'RAW' } },
      body: { state: 'COLLECTED', requiredG: 350, optionalG: 0, revision: 2 },
    })
  })

  it('keeps a marked food that needs a review in view', async () => {
    respondWith({
      meals: [reviewMeal()],
      items: [itemWith({ reviewMealIds: ['meal-1'], mark: markWith() })],
    })
    await renderWithQuery(<ShoppingListScreen />)

    expect(await screen.findByText('Rice · raw')).toBeTruthy()
    expect(screen.queryByText('Bought · 1')).toBeNull()
  })

  async function openHaveSheet(item = itemWith()) {
    respondWith({ items: [item] })
    jest.mocked(apiClient.PUT).mockResolvedValue(apiResult(200, {}))
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)
    await user.press(
      await screen.findByRole('button', { name: /^Rice · raw\./ }),
    )
    return user
  }

  it('shows the picture of a food in its details', async () => {
    await openHaveSheet(
      itemWith({
        images: [
          {
            url: 'https://images.example.test/catalog/v1/x-288.webp',
            width: 288,
            height: 288,
          },
        ],
      }),
    )

    expect(screen.getAllByTestId('catalog-image')).toHaveLength(2)
  })

  it('shows the meals that need a food and asks how much is at home with the needed amount filled in', async () => {
    const user = await openHaveSheet()

    expect(screen.getByText(/: Lentil soup$/)).toBeTruthy()
    await user.press(screen.getByRole('button', { name: 'I already have it' }))
    expect(screen.getByLabelText('How much do you have?').props.value).toBe(
      '250',
    )
    await user.press(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(apiClient.PUT).toHaveBeenCalledWith(MARK_PATH, {
        params: { path: { id: 'plan-1', foodKey: 'rice', form: 'RAW' } },
        body: {
          state: 'ALREADY_HAVE',
          requiredG: 250,
          optionalG: 0,
          revision: null,
        },
      }),
    )
  })

  it('keeps the rest to buy when there is less at home than needed', async () => {
    const user = await openHaveSheet(itemWith({ optionalG: 50 }))

    await user.press(screen.getByRole('button', { name: 'I already have it' }))
    const field = screen.getByLabelText('How much do you have?')
    expect(field.props.value).toBe('300')
    await user.clear(field)
    await user.type(field, '120,5')
    await user.press(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(apiClient.PUT).toHaveBeenCalledWith(
        MARK_PATH,
        expect.objectContaining({
          body: {
            state: 'ALREADY_HAVE',
            requiredG: 120.5,
            optionalG: 0,
            revision: null,
          },
        }),
      ),
    )
  })

  it('counts what is at home beyond the required amount as optional', async () => {
    const user = await openHaveSheet(itemWith({ optionalG: 50 }))

    await user.press(screen.getByRole('button', { name: 'I already have it' }))
    const field = screen.getByLabelText('How much do you have?')
    await user.clear(field)
    await user.type(field, '270')
    await user.press(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(apiClient.PUT).toHaveBeenCalledWith(
        MARK_PATH,
        expect.objectContaining({
          body: expect.objectContaining({ requiredG: 250, optionalG: 20 }),
        }),
      ),
    )
  })

  it.each(['', '0', 'a lot'])(
    'refuses %j as the amount at home and sends nothing',
    async (text) => {
      const user = await openHaveSheet()

      await user.press(
        screen.getByRole('button', { name: 'I already have it' }),
      )
      const field = screen.getByLabelText('How much do you have?')
      await user.clear(field)
      if (text !== '') await user.type(field, text)
      await user.press(screen.getByRole('button', { name: 'Save' }))

      expect(
        await screen.findByText(
          text === ''
            ? 'This field is required.'
            : 'Enter an amount between 0.1 and 10,000,000 g.',
        ),
      ).toBeTruthy()
      expect(apiClient.PUT).not.toHaveBeenCalled()
    },
  )

  it('goes back to the food without marking it', async () => {
    const user = await openHaveSheet()

    await user.press(screen.getByRole('button', { name: 'I already have it' }))
    await user.press(screen.getAllByRole('button', { name: 'Back' }).at(-1)!)

    expect(
      screen.getByRole('button', { name: 'I already have it' }),
    ).toBeTruthy()
    expect(apiClient.PUT).not.toHaveBeenCalled()
  })

  it('lets the amount at home be changed and starts from the stored amount', async () => {
    const user = await openHaveSheet(
      itemWith({
        mark: {
          state: 'ALREADY_HAVE',
          requiredG: 100,
          optionalG: 0,
          markedAt: '2026-12-22T10:00:00.000Z',
          revision: 3,
          moreRequiredG: 150,
          moreOptionalG: 0,
        },
      }),
    )

    await user.press(screen.getByRole('button', { name: 'I already have it' }))

    expect(screen.getByLabelText('How much do you have?').props.value).toBe(
      '100',
    )
  })

  it('marks an unmeasured food as at home without asking how much', async () => {
    const user = await openHaveSheet(
      itemWith({ requiredG: 0, unmeasured: true }),
    )

    await user.press(screen.getByRole('button', { name: 'I already have it' }))

    expect(screen.queryByLabelText('How much do you have?')).toBeNull()
    expect(apiClient.PUT).toHaveBeenCalledWith(
      MARK_PATH,
      expect.objectContaining({
        body: expect.objectContaining({ state: 'ALREADY_HAVE', requiredG: 0 }),
      }),
    )
  })
})

describe('ShoppingListScreen own items', () => {
  async function findSectionAddButton() {
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Add item' })).toHaveLength(
        2,
      ),
    )
    return screen.getAllByRole('button', { name: 'Add item' })[1]!
  }

  it('adds an item from the button beside the title without scrolling down', async () => {
    respondWith({ items: [itemWith()] })
    jest.mocked(apiClient.PUT).mockResolvedValue(apiResult(200, {}))
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)

    const [headerButton] = await screen.findAllByRole('button', {
      name: 'Add item',
    })
    await user.press(headerButton!)
    await user.type(screen.getByLabelText('Item'), 'Paper towels')
    await user.press(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(apiClient.PUT).toHaveBeenCalledWith(
        ITEM_PATH,
        expect.objectContaining({
          body: expect.objectContaining({ name: 'Paper towels' }),
        }),
      ),
    )
  })

  it('adds an item with the id chosen when the sheet opened', async () => {
    respondWith({ items: [] })
    jest.mocked(apiClient.PUT).mockResolvedValue(apiResult(200, {}))
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)

    await user.press(await findSectionAddButton())
    await user.type(screen.getByLabelText('Item'), 'Paper towels')
    await user.press(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(apiClient.PUT).toHaveBeenCalledWith(ITEM_PATH, {
        params: { path: { id: 'plan-1', itemId: 'item-new' } },
        body: {
          name: 'Paper towels',
          quantity: null,
          collected: false,
          revision: null,
        },
      }),
    )
  })

  it('says inside the sheet why an item could not be added', async () => {
    respondWith({ items: [] })
    jest
      .mocked(apiClient.PUT)
      .mockResolvedValue(apiError(409, 'SHOPPING_ITEM_LIMIT_REACHED'))
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)

    await user.press(await findSectionAddButton())
    await user.type(screen.getByLabelText('Item'), 'Paper towels')
    await user.press(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByText(
        'The list is full. Remove an item before adding another.',
      ),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })

  it('closes the sheet when a repeated save finds the item already added', async () => {
    respondWith({ items: [] })
    jest
      .mocked(apiClient.PUT)
      .mockResolvedValue(apiError(409, 'SHOPPING_ITEM_CONFLICT'))
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)

    await user.press(await findSectionAddButton())
    await user.type(screen.getByLabelText('Item'), 'Paper towels')
    await user.press(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull(),
    )
  })

  it('ticks an item off at its revision', async () => {
    respondWith({ manualItems: [ownItem()] })
    jest.mocked(apiClient.PUT).mockResolvedValue(apiResult(200, {}))
    await renderWithQuery(<ShoppingListScreen />)

    await userEvent.setup().press(
      await screen.findByRole('button', {
        name: 'Mark Paper towels as bought',
      }),
    )

    expect(apiClient.PUT).toHaveBeenCalledWith(ITEM_PATH, {
      params: { path: { id: 'plan-1', itemId: 'item-1' } },
      body: {
        name: 'Paper towels',
        quantity: '2 packs',
        collected: true,
        revision: 1,
      },
    })
  })

  it('deletes an item after the confirmation and keeps the dialog busy meanwhile', async () => {
    respondWith({ manualItems: [ownItem()] })
    const { answer, promise } = deferredAnswer()
    jest.mocked(apiClient.DELETE).mockReturnValue(promise)
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingListScreen />)

    await user.press(
      await screen.findByRole('button', { name: 'Delete Paper towels' }),
    )
    await user.press(screen.getByRole('button', { name: 'Delete' }))

    expect(
      screen.getByRole('button', { name: 'Delete', busy: true }),
    ).toBeTruthy()
    expect(apiClient.DELETE).toHaveBeenCalledWith(ITEM_PATH, {
      params: {
        path: { id: 'plan-1', itemId: 'item-1' },
        query: { revision: 1 },
      },
    })
    respondWith({ manualItems: [] })
    answer.send(apiResult(204))
    await waitFor(() => expect(screen.queryByText('Paper towels')).toBeNull())
  })
})
