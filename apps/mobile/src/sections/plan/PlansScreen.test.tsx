import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type { PlanSummary } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import {
  createTestQueryClient,
  renderWithQuery,
} from '@/test-utils/renderWithQuery'
import { shouldRetryRequest } from '@/utils/errors'

import { PlansScreen } from './PlansScreen'

const mockPush = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn() },
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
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
    archivedAt: null,
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
    ...changes,
  }
}

function respondWith(items: PlanSummary[], nextCursor: string | null = null) {
  jest
    .mocked(apiClient.GET)
    .mockResolvedValue(apiResult(200, { items, nextCursor }))
}

async function renderPlans() {
  await renderWithQuery(
    <PlansScreen />,
    createTestQueryClient({ retry: shouldRetryRequest }),
  )
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('PlansScreen', () => {
  it('asks for the open plans of the account', async () => {
    respondWith([])

    await renderPlans()

    await screen.findByText('No plans yet. Create one to start.')
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans', {
      params: { query: { cursor: undefined } },
    })
  })

  it('names a plan without a label by its dates and tells its state', async () => {
    respondWith([planWith()])

    await renderPlans()

    expect(
      await screen.findByText('7 December 2026 – 9 December 2026'),
    ).toBeTruthy()
    expect(screen.getByText('Saved · Meals chosen: 3 · People: 2')).toBeTruthy()
  })

  it('shows the label first and the dates under it', async () => {
    respondWith([planWith({ label: 'Week 50', status: 'DRAFT', mealCount: 0 })])

    await renderPlans()

    expect(await screen.findByText('Week 50')).toBeTruthy()
    expect(screen.getByText('7 December 2026 – 9 December 2026')).toBeTruthy()
    expect(screen.getByText('Draft · Meals chosen: 0 · People: 2')).toBeTruthy()
  })

  it('opens the plan that was pressed', async () => {
    respondWith([planWith(), planWith({ id: 'plan-2', label: 'Week 51' })])
    await renderPlans()

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Week 51/ }))

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/plan/[planId]',
      params: { planId: 'plan-2' },
    })
  })

  it('starts creating a plan from the main button', async () => {
    respondWith([])
    await renderPlans()

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Create plan' }))

    expect(mockPush).toHaveBeenCalledWith('/create-plan')
  })

  it('loads the next page with the cursor and keeps the first page', async () => {
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(
        apiResult(200, {
          items: [planWith({ label: 'First' })],
          nextCursor: 'c1',
        }),
      )
      .mockResolvedValueOnce(
        apiResult(200, {
          items: [planWith({ id: 'plan-2', label: 'Second' })],
          nextCursor: null,
        }),
      )
    await renderPlans()

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Show more' }))

    expect(await screen.findByText('Second')).toBeTruthy()
    expect(screen.getByText('First')).toBeTruthy()
    expect(apiClient.GET).toHaveBeenLastCalledWith('/api/v1/plans', {
      params: { query: { cursor: 'c1' } },
    })
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('says it could not load and tries again on request', async () => {
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(apiError(422, 'VALIDATION_FAILED'))
      .mockResolvedValueOnce(apiResult(200, { items: [], nextCursor: null }))
    await renderPlans()

    expect(await screen.findByText('Could not load your plans.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Create plan' })).toBeNull()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() =>
      expect(
        screen.getByText('No plans yet. Create one to start.'),
      ).toBeTruthy(),
    )
  })
})
