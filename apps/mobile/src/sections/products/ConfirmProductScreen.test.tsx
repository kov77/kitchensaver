import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type { DeclarationStatus } from '@/api/types'
import { ALLERGEN_CODES } from '@/components/organisms/allergy/constants'
import type { AllergenCode } from '@/core/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { ConfirmProductScreen } from './ConfirmProductScreen'
import { BREAD, BREAD_CONFIRMATION } from './fixtures'

const DECLARED_STATUS: Partial<Record<AllergenCode, DeclarationStatus>> = {
  WHEAT: 'CONTAINS',
  SESAME: 'MAY_CONTAIN',
}

const mockBack = jest.fn()
const mockReplace = jest.fn()
let mockCanGoBack = true
let mockFoodKey = 'food:bread'

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn() },
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => mockCanGoBack,
  }),
  useLocalSearchParams: () => ({ foodKey: mockFoodKey }),
}))

function answerWith(confirmations: (typeof BREAD_CONFIRMATION)[]) {
  jest
    .mocked(apiClient.GET)
    .mockImplementation(async (path) =>
      path === '/api/v1/product-confirmations/foods'
        ? apiResult(200, { items: [BREAD] })
        : apiResult(200, { items: confirmations }),
    )
}

const GROUP_LABEL = { contains: 'Contains', mayContain: 'May contain' }

function getChip(name: string, group: 'contains' | 'mayContain') {
  return screen.getByRole('checkbox', {
    name: `${GROUP_LABEL[group]}: ${name}`,
  })
}

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Product name'), 'Brand loaf')
  await user.type(
    screen.getByLabelText('Ingredients, as printed on the label'),
    'wheat flour, water',
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  mockCanGoBack = true
  mockFoodKey = 'food:bread'
})

describe('ConfirmProductScreen', () => {
  it('names the food and asks to copy the label', async () => {
    answerWith([])

    await renderWithQuery(<ConfirmProductScreen />)

    expect(await screen.findByText('Confirm Bread')).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'About this screen' }))
    expect(
      screen.getByText(
        'Copy what is printed on the package of the product you buy. The confirmation counts only for exactly this product.',
      ),
    ).toBeTruthy()
  })

  it('refuses to save an empty form and sends nothing', async () => {
    answerWith([])
    await renderWithQuery(<ConfirmProductScreen />)
    const user = userEvent.setup()

    await user.press(await screen.findByRole('button', { name: 'Save' }))

    expect(await screen.findAllByText('This field is required.')).toHaveLength(
      3,
    )
    expect(apiClient.POST).not.toHaveBeenCalled()
  })

  it('does not save until the label is marked as read', async () => {
    answerWith([])
    await renderWithQuery(<ConfirmProductScreen />)
    const user = userEvent.setup()
    await fillRequiredFields(user)

    await user.press(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findAllByText('This field is required.')).toHaveLength(
      1,
    )
    expect(apiClient.POST).not.toHaveBeenCalled()
  })

  it('sends the typed label with an answer for every allergen and goes back', async () => {
    answerWith([])
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiResult(200, BREAD_CONFIRMATION))
    await renderWithQuery(<ConfirmProductScreen />)
    const user = userEvent.setup()
    await fillRequiredFields(user)
    await user.press(getChip('Wheat', 'contains'))
    await user.press(getChip('Sesame', 'mayContain'))
    await user.press(
      screen.getByRole('checkbox', {
        name: 'I read the whole label. Allergens I did not select are not listed on it.',
      }),
    )

    await user.press(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mockBack).toHaveBeenCalled())
    expect(apiClient.POST).toHaveBeenCalledWith(
      '/api/v1/product-confirmations',
      {
        body: {
          foodKey: 'food:bread',
          productName: 'Brand loaf',
          barcode: null,
          ingredientsText: 'wheat flour, water',
          declarations: ALLERGEN_CODES.map((allergen) => ({
            allergen,
            status: DECLARED_STATUS[allergen] ?? 'ABSENT',
          })),
        },
      },
    )
  })

  it('keeps an allergen in one group only', async () => {
    answerWith([])
    await renderWithQuery(<ConfirmProductScreen />)
    const user = userEvent.setup()
    await screen.findByText('Confirm Bread')

    await user.press(getChip('Milk', 'contains'))
    await user.press(getChip('Milk', 'mayContain'))

    expect(getChip('Milk', 'contains').props.accessibilityState.checked).toBe(
      false,
    )
    expect(getChip('Milk', 'mayContain').props.accessibilityState.checked).toBe(
      true,
    )
  })

  it('fills the form from the confirmation but asks to read the label again', async () => {
    answerWith([BREAD_CONFIRMATION])
    await renderWithQuery(<ConfirmProductScreen />)

    expect(await screen.findByDisplayValue('Brand loaf')).toBeTruthy()
    expect(screen.getByDisplayValue('wheat flour, water, salt')).toBeTruthy()
    expect(getChip('Wheat', 'contains').props.accessibilityState.checked).toBe(
      true,
    )
    expect(
      screen.getByRole('checkbox', { name: /I read the whole label/ }).props
        .accessibilityState.checked,
    ).toBe(false)
  })

  it('shows what the server answered when saving fails', async () => {
    answerWith([])
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiError(422, 'FOOD_NOT_CONFIRMABLE'))
    await renderWithQuery(<ConfirmProductScreen />)
    const user = userEvent.setup()
    await fillRequiredFields(user)
    await user.press(
      screen.getByRole('checkbox', { name: /I read the whole label/ }),
    )

    await user.press(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByText(
        'This food does not need a product confirmation.',
      ),
    ).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('sends the label once when Save is pressed twice', async () => {
    answerWith([])
    jest.mocked(apiClient.POST).mockReturnValue(new Promise(() => undefined))
    await renderWithQuery(<ConfirmProductScreen />)
    const user = userEvent.setup()
    await fillRequiredFields(user)
    await user.press(
      screen.getByRole('checkbox', { name: /I read the whole label/ }),
    )

    await user.press(screen.getByRole('button', { name: 'Save' }))
    await user.press(screen.getByRole('button', { name: 'Save' }))

    expect(apiClient.POST).toHaveBeenCalledTimes(1)
  })

  it('goes to the list when there is nothing to go back to', async () => {
    mockCanGoBack = false
    answerWith([])
    await renderWithQuery(<ConfirmProductScreen />)

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Back' }))

    expect(mockReplace).toHaveBeenCalledWith('/my-products')
  })

  it('says so when the food can no longer be confirmed', async () => {
    mockFoodKey = 'food:unknown'
    answerWith([])

    await renderWithQuery(<ConfirmProductScreen />)

    expect(
      await screen.findByText('This food can no longer be confirmed.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
  })
})
