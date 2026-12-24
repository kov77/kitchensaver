import { screen, userEvent } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type { PlanSummary } from '@/api/types'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'
import { toIsoDate } from '@/utils/dates'

import { ShoppingTabScreen } from './ShoppingTabScreen'

const mockNavigate = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn() },
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavigate, push: jest.fn() }),
}))

function planWith(changes: Partial<PlanSummary> = {}): PlanSummary {
  return {
    id: 'plan-1',
    label: null,
    status: 'SAVED',
    periodStart: '2026-12-07',
    days: 3,
    timezone: 'Europe/Kyiv',
    participantCount: 2,
    mealCount: 3,
    extraPortions: 0,
    revision: 4,
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
    ...changes,
  }
}

function answer(plans: PlanSummary[]) {
  jest.mocked(apiClient.GET).mockImplementation((async (path: string) =>
    path === '/api/v1/plans'
      ? apiResult(200, { items: plans, nextCursor: null })
      : apiResult(200, {
          revision: 4,
          meals: [],
          items: [
            {
              foodKey: 'food:rice-white-raw',
              images: [],
              form: 'RAW',
              name: 'Rice',
              requiredG: 250,
              optionalG: 0,
              unmeasured: false,
              mealIds: [],
              reviewMealIds: [],
              labelCheckMealIds: [],
              department: 'GRAINS_PASTA_LEGUMES',
              contributions: [],
              mark: null,
            },
          ],
          manualItems: [],
        })) as never)
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('ShoppingTabScreen', () => {
  it('shows the shopping list of the plan for today', async () => {
    answer([planWith({ periodStart: toIsoDate(new Date()) })])

    await renderWithQuery(<ShoppingTabScreen />)

    expect(await screen.findByText('Rice · raw')).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/shopping-list',
      { params: { path: { id: 'plan-1' } } },
    )
  })

  it('switches between the lists of the plans ahead from the title', async () => {
    const today = new Date()
    const later = new Date(today)
    later.setDate(today.getDate() + 7)
    answer([
      planWith({
        id: 'plan-later',
        label: 'Next week',
        periodStart: toIsoDate(later),
      }),
      planWith({
        id: 'plan-now',
        label: 'This week',
        periodStart: toIsoDate(today),
      }),
    ])
    const user = userEvent.setup()
    await renderWithQuery(<ShoppingTabScreen />)

    const title = await screen.findByRole('button', {
      name: 'This week. Choose a plan',
    })
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/shopping-list',
      { params: { path: { id: 'plan-now' } } },
    )
    await user.press(title)
    expect(
      screen
        .getAllByRole('menuitem')
        .map(({ props }) => props.accessibilityLabel),
    ).toEqual(['This week', 'Next week'])
    await user.press(screen.getByRole('menuitem', { name: 'Next week' }))

    expect(
      await screen.findByRole('button', { name: 'Next week. Choose a plan' }),
    ).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/plans/{id}/shopping-list',
      { params: { path: { id: 'plan-later' } } },
    )
  })

  it('keeps the plain title when there is only one plan ahead', async () => {
    answer([planWith({ periodStart: toIsoDate(new Date()) })])

    await renderWithQuery(<ShoppingTabScreen />)

    expect(
      await screen.findByRole('header', { name: 'Shopping list' }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Choose a plan$/ })).toBeNull()
  })

  it('offers the plans when there is no saved plan ahead', async () => {
    answer([planWith({ status: 'DRAFT', periodStart: toIsoDate(new Date()) })])

    await renderWithQuery(<ShoppingTabScreen />)

    expect(
      await screen.findByText(/There is no saved plan for today/),
    ).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Open plans' }))
    expect(mockNavigate).toHaveBeenCalledWith('/')
  })
})
