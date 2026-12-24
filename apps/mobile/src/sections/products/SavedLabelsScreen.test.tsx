import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { BREAD, BREAD_CONFIRMATION, SOY_SAUCE } from './fixtures'
import { SavedLabelsScreen } from './SavedLabelsScreen'

const mockPush = jest.fn()
const mockBack = jest.fn()
const mockReplace = jest.fn()
let mockCanGoBack = true

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), DELETE: jest.fn() },
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => mockCanGoBack,
  }),
}))

const SEARCH_LABEL = 'Search foods'

function answerWith(
  confirmations: (typeof BREAD_CONFIRMATION)[],
  foods = [BREAD, SOY_SAUCE],
) {
  jest
    .mocked(apiClient.GET)
    .mockImplementation(async (path) =>
      path === '/api/v1/product-confirmations/foods'
        ? apiResult(200, { items: foods })
        : apiResult(200, { items: confirmations }),
    )
}

beforeEach(() => {
  jest.clearAllMocks()
  mockCanGoBack = true
})

describe('SavedLabelsScreen', () => {
  it('warns that the check applies only to the described product', async () => {
    answerWith([])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByText(/uses only the product you describe here/),
    ).toBeTruthy()
    expect(
      screen.getByText(/never-include foods and your own allergies/),
    ).toBeTruthy()
  })

  it('lists no catalog food until a search is typed', async () => {
    answerWith([])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(await screen.findByText('No labels saved yet.')).toBeTruthy()
    expect(screen.getByLabelText(SEARCH_LABEL)).toBeTruthy()
    expect(screen.queryByText('Bread')).toBeNull()
    expect(screen.queryByText('Soy sauce')).toBeNull()
    expect(screen.queryByText(/Dishes/)).toBeNull()
  })

  it('finds the foods whose name holds the search, ignoring the case', async () => {
    answerWith([])
    await renderWithQuery(<SavedLabelsScreen />)

    await userEvent
      .setup()
      .type(await screen.findByLabelText(SEARCH_LABEL), 'SAUCE')

    expect(await screen.findByText('Soy sauce')).toBeTruthy()
    expect(screen.queryByText('Bread')).toBeNull()
  })

  it('says when no food matches the search', async () => {
    answerWith([])
    await renderWithQuery(<SavedLabelsScreen />)

    await userEvent
      .setup()
      .type(await screen.findByLabelText(SEARCH_LABEL), 'cheese')

    expect(await screen.findByText('No food matches this search.')).toBeTruthy()
  })

  it('shows a confirmed product with its allergens and the text that was typed', async () => {
    answerWith([BREAD_CONFIRMATION])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(await screen.findByText('Brand loaf')).toBeTruthy()
    expect(
      await screen.findByText(
        'Label checked on Dec 1, 2026. Counts in plans until Dec 1, 2099.',
      ),
    ).toBeTruthy()
    expect(screen.getByText('Contains: Wheat')).toBeTruthy()
    expect(screen.getByText('May contain: Sesame')).toBeTruthy()
    expect(
      screen.getByText('Ingredients you typed: wheat flour, water, salt'),
    ).toBeTruthy()
  })

  it('names a label without a product name after its food', async () => {
    answerWith([{ ...BREAD_CONFIRMATION, productName: null }])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByRole('button', { name: 'Remove Bread' }),
    ).toBeTruthy()
    expect(screen.queryByText('Brand loaf')).toBeNull()
  })

  it('names a label whose food left the dishes and has no product name', async () => {
    answerWith([{ ...BREAD_CONFIRMATION, productName: null }], [SOY_SAUCE])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByText('A food no longer used in dishes'),
    ).toBeTruthy()
  })

  it('does not offer a food again once it is confirmed', async () => {
    answerWith([BREAD_CONFIRMATION])
    await renderWithQuery(<SavedLabelsScreen />)
    await screen.findByText('Brand loaf')

    await userEvent.setup().type(screen.getByLabelText(SEARCH_LABEL), 'a')

    expect(
      await screen.findByRole('button', {
        name: 'Check the label of Soy sauce',
      }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Check the label of Bread' }),
    ).toBeNull()
  })

  it('says when a confirmation has expired', async () => {
    answerWith([
      { ...BREAD_CONFIRMATION, expiresAt: '2020-01-01T12:00:00.000Z' },
    ])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByText(
        'Expired on Jan 1, 2020. Update it to use it in plans.',
      ),
    ).toBeTruthy()
  })

  it('opens the form of the food that was pressed', async () => {
    answerWith([BREAD_CONFIRMATION])
    await renderWithQuery(<SavedLabelsScreen />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(SEARCH_LABEL), 'soy')

    await user.press(
      await screen.findByRole('button', {
        name: 'Check the label of Soy sauce',
      }),
    )

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/confirm-product/[foodKey]',
      params: { foodKey: 'food:soy-sauce' },
    })
  })

  it('opens the form again to update a confirmed product', async () => {
    answerWith([BREAD_CONFIRMATION])
    await renderWithQuery(<SavedLabelsScreen />)

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Update Bread' }))

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/confirm-product/[foodKey]',
      params: { foodKey: 'food:bread' },
    })
  })

  it('removes a confirmation only after the dialog is confirmed', async () => {
    answerWith([BREAD_CONFIRMATION])
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    await renderWithQuery(<SavedLabelsScreen />)
    const user = userEvent.setup()

    await user.press(
      await screen.findByRole('button', { name: 'Remove Bread' }),
    )

    expect(apiClient.DELETE).not.toHaveBeenCalled()
    expect(
      screen.getByText('Plans will treat Bread as unverified again.'),
    ).toBeTruthy()

    await user.press(screen.getByRole('button', { name: 'Remove' }))

    await waitFor(() =>
      expect(apiClient.DELETE).toHaveBeenCalledWith(
        '/api/v1/product-confirmations/{foodKey}',
        { params: { path: { foodKey: 'food:bread' } } },
      ),
    )
    await waitFor(() => expect(apiClient.GET).toHaveBeenCalledTimes(4))
    expect(screen.queryByText('Remove this product?')).toBeNull()
  })

  it('keeps the confirmation when the dialog is cancelled', async () => {
    answerWith([BREAD_CONFIRMATION])
    await renderWithQuery(<SavedLabelsScreen />)
    const user = userEvent.setup()

    await user.press(
      await screen.findByRole('button', { name: 'Remove Bread' }),
    )
    await user.press(screen.getByRole('button', { name: 'Keep it' }))

    expect(apiClient.DELETE).not.toHaveBeenCalled()
    expect(screen.queryByText('Remove this product?')).toBeNull()
  })

  it('shows why a removal failed', async () => {
    answerWith([BREAD_CONFIRMATION])
    jest
      .mocked(apiClient.DELETE)
      .mockResolvedValue(apiError(404, 'FOOD_NOT_FOUND'))
    await renderWithQuery(<SavedLabelsScreen />)
    const user = userEvent.setup()

    await user.press(
      await screen.findByRole('button', { name: 'Remove Bread' }),
    )
    await user.press(screen.getByRole('button', { name: 'Remove' }))

    expect(
      await screen.findByText('This food is no longer available.'),
    ).toBeTruthy()
  })

  it('offers to try again when the products cannot be loaded', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(apiError(500, 'INTERNAL'))

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByText('Could not load your products.'),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('says a confirmation of an older revision is outdated and offers to update it', async () => {
    answerWith([{ ...BREAD_CONFIRMATION, foodRevision: 1 }])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByText(
        'Outdated: the food changed. Update it to use it in plans.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/Counts in plans until/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Update Bread' })).toBeTruthy()
  })

  it('still lists the confirmations and lets them be removed when the foods fail to load', async () => {
    jest
      .mocked(apiClient.GET)
      .mockImplementation(async (path) =>
        path === '/api/v1/product-confirmations/foods'
          ? apiError(500, 'INTERNAL')
          : apiResult(200, { items: [BREAD_CONFIRMATION] }),
      )

    await renderWithQuery(<SavedLabelsScreen />)

    expect(await screen.findByText('Brand loaf')).toBeTruthy()
    expect(
      await screen.findByText('Could not load your products.'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        /Could not check whether this confirmation still applies/,
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/Counts in plans until/)).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Remove Brand loaf' }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Update/ })).toBeNull()
  })

  it('does not call a confirmation current while the foods are still loading', async () => {
    jest
      .mocked(apiClient.GET)
      .mockImplementation(async (path) =>
        path === '/api/v1/product-confirmations/foods'
          ? new Promise(() => {})
          : apiResult(200, { items: [BREAD_CONFIRMATION] }),
      )

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByText(
        'Checking whether this confirmation still applies…',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/Counts in plans until/)).toBeNull()
  })

  it('does not call a confirmation current when its food left the catalog', async () => {
    answerWith([BREAD_CONFIRMATION], [SOY_SAUCE])

    await renderWithQuery(<SavedLabelsScreen />)

    expect(
      await screen.findByText(
        /Could not check whether this confirmation still applies/,
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/Counts in plans until/)).toBeNull()
  })

  it('goes back, or to the start when there is nowhere to go back to', async () => {
    answerWith([])
    await renderWithQuery(<SavedLabelsScreen />)
    const user = userEvent.setup()

    await user.press(await screen.findByRole('button', { name: 'Back' }))
    expect(mockBack).toHaveBeenCalledTimes(1)

    mockCanGoBack = false
    await user.press(screen.getByRole('button', { name: 'Back' }))
    expect(mockReplace).toHaveBeenCalledWith('/account')
  })
})
