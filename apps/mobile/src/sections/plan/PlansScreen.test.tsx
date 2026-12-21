import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type { PlanSummary } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import {
  createTestQueryClient,
  renderWithQuery,
} from '@/test-utils/renderWithQuery'
import { showToast } from '@/core/toast/toastStore'
import { shouldRetryRequest } from '@/utils/errors'

import { PlansScreen } from './PlansScreen'

const mockPush = jest.fn()

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn() },
}))

jest.mock('@/core/toast/toastStore', () => ({ showToast: jest.fn() }))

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

type Page = { items: PlanSummary[]; nextCursor: string | null }

function respondWith({
  saved = [],
  drafts = [],
}: {
  saved?: PlanSummary[]
  drafts?: PlanSummary[]
}) {
  jest.mocked(apiClient.GET).mockImplementation(((
    _path: string,
    { params }: { params: { query: { status: string } } },
  ) =>
    Promise.resolve(
      apiResult(200, {
        items: params.query.status === 'drafts' ? drafts : saved,
        nextCursor: null,
      } satisfies Page),
    )) as never)
}

async function renderPlans() {
  await renderWithQuery(
    <PlansScreen />,
    createTestQueryClient({ retry: shouldRetryRequest }),
  )
}

const DRAFT = planWith({
  id: 'plan-9',
  label: 'Next week',
  status: 'DRAFT',
  mealCount: 0,
  revision: 2,
})

beforeEach(() => {
  jest.clearAllMocks()
})

describe('PlansScreen', () => {
  it('asks for the saved plans and the drafts apart', async () => {
    respondWith({})

    await renderPlans()

    await screen.findByText('No saved plans yet. Create one to start.')
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans', {
      params: { query: { status: 'saved', cursor: undefined } },
    })
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans', {
      params: { query: { status: 'drafts', cursor: undefined } },
    })
    expect(screen.queryByRole('header', { name: 'Drafts' })).toBeNull()
  })

  it('names a plan without a label by its dates and tells its state', async () => {
    respondWith({ saved: [planWith()] })

    await renderPlans()

    expect(
      await screen.findByText('7 December 2026 – 9 December 2026'),
    ).toBeTruthy()
    expect(screen.getByText('Saved · Meals chosen: 3 · People: 2')).toBeTruthy()
  })

  it('shows drafts in their own section with the label first', async () => {
    respondWith({ saved: [planWith()], drafts: [DRAFT] })

    await renderPlans()

    expect(await screen.findByText('Next week')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Saved plans' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Drafts' })).toBeTruthy()
    expect(screen.getByText('Draft · Meals chosen: 0 · People: 2')).toBeTruthy()
  })

  it('opens the plan that was pressed', async () => {
    respondWith({
      saved: [planWith(), planWith({ id: 'plan-2', label: 'Week 51' })],
    })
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
    respondWith({})
    await renderPlans()

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Create plan' }))

    expect(mockPush).toHaveBeenCalledWith('/create-plan')
  })

  it('discards a draft at its revision after the person confirms', async () => {
    respondWith({ drafts: [DRAFT] })
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, DRAFT))
    const user = userEvent.setup()
    await renderPlans()

    await user.press(
      await screen.findByRole('button', { name: 'Delete Next week' }),
    )
    expect(
      screen.getByText(
        'The draft for 7 December 2026 – 9 December 2026 is closed and its menu is not kept.',
      ),
    ).toBeTruthy()
    await user.press(screen.getByRole('button', { name: 'Discard' }))

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({ message: 'Draft discarded.' }),
    )
    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/plans/{id}/discard', {
      params: { path: { id: 'plan-9' } },
      body: { revision: 2 },
    })
  })

  it('archives a saved plan and says it is not deleted', async () => {
    respondWith({ saved: [planWith({ label: 'Week 50' })] })
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, planWith()))
    const user = userEvent.setup()
    await renderPlans()

    await user.press(
      await screen.findByRole('button', { name: 'Delete Week 50' }),
    )
    expect(
      screen.getByText(
        'The plan for 7 December 2026 – 9 December 2026 leaves your plans and the shopping list. It is archived, not deleted.',
      ),
    ).toBeTruthy()
    await user.press(screen.getByRole('button', { name: 'Archive' }))

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({ message: 'Plan archived.' }),
    )
    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/plans/{id}/archive', {
      params: { path: { id: 'plan-1' } },
    })
  })

  it('sends nothing when the person cancels', async () => {
    respondWith({ drafts: [DRAFT] })
    const user = userEvent.setup()
    await renderPlans()

    await user.press(
      await screen.findByRole('button', { name: 'Delete Next week' }),
    )
    await user.press(screen.getByRole('button', { name: 'Cancel' }))

    expect(apiClient.POST).not.toHaveBeenCalled()
    expect(screen.queryByText('Discard this draft?')).toBeNull()
  })

  it('says why a draft saved elsewhere was not discarded', async () => {
    respondWith({ drafts: [DRAFT] })
    jest
      .mocked(apiClient.POST)
      .mockResolvedValue(apiError(409, 'PLAN_NOT_DRAFT'))
    const user = userEvent.setup()
    await renderPlans()

    await user.press(
      await screen.findByRole('button', { name: 'Delete Next week' }),
    )
    await user.press(screen.getByRole('button', { name: 'Discard' }))

    expect(
      await screen.findByText(
        'This plan is no longer a draft, so it was not discarded.',
      ),
    ).toBeTruthy()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('loads the next page with the cursor and keeps the first page', async () => {
    jest.mocked(apiClient.GET).mockImplementation(((
      _path: string,
      { params }: { params: { query: { status: string; cursor?: string } } },
    ) => {
      const { status, cursor } = params.query
      if (status === 'drafts')
        return Promise.resolve(apiResult(200, { items: [], nextCursor: null }))
      return Promise.resolve(
        apiResult(
          200,
          cursor === 'c1'
            ? {
                items: [planWith({ id: 'plan-2', label: 'Second' })],
                nextCursor: null,
              }
            : { items: [planWith({ label: 'First' })], nextCursor: 'c1' },
        ),
      )
    }) as never)
    await renderPlans()

    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Show more' }))

    expect(await screen.findByText('Second')).toBeTruthy()
    expect(screen.getByText('First')).toBeTruthy()
    expect(apiClient.GET).toHaveBeenLastCalledWith('/api/v1/plans', {
      params: { query: { status: 'saved', cursor: 'c1' } },
    })
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('says it could not load and tries again on request', async () => {
    let failSaved = true
    jest.mocked(apiClient.GET).mockImplementation(((
      _path: string,
      { params }: { params: { query: { status: string } } },
    ) => {
      if (params.query.status === 'saved' && failSaved) {
        failSaved = false
        return Promise.resolve(apiError(422, 'VALIDATION_FAILED'))
      }
      return Promise.resolve(apiResult(200, { items: [], nextCursor: null }))
    }) as never)
    await renderPlans()

    expect(await screen.findByText('Could not load your plans.')).toBeTruthy()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() =>
      expect(
        screen.getByText('No saved plans yet. Create one to start.'),
      ).toBeTruthy(),
    )
  })
})
