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
  apiClient: { GET: jest.fn(), DELETE: jest.fn() },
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
  it('shows the saved plans first and asks for the drafts only on their tab', async () => {
    respondWith({})
    await renderPlans()

    await screen.findByText('No saved plans yet. Create one to start.')
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans', {
      params: { query: { status: 'saved', cursor: undefined } },
    })
    expect(screen.getByRole('tab', { name: 'Saved' })).toBeSelected()
    await userEvent.setup().press(screen.getByRole('tab', { name: 'Drafts' }))

    expect(
      await screen.findByText(
        'No drafts. A draft appears when a plan is created and not saved yet.',
      ),
    ).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/plans', {
      params: { query: { status: 'drafts', cursor: undefined } },
    })
  })

  it('names a plan without a label by its dates and tells its state', async () => {
    respondWith({ saved: [planWith()] })

    await renderPlans()

    expect(await screen.findByText('Dec 7 – Dec 9')).toBeTruthy()
    expect(screen.getByText('Saved · Meals chosen: 3 · People: 2')).toBeTruthy()
  })

  it('shows drafts on their own tab with the label first', async () => {
    respondWith({ saved: [planWith()], drafts: [DRAFT] })
    await renderPlans()
    await screen.findByText('Dec 7 – Dec 9')

    await userEvent.setup().press(screen.getByRole('tab', { name: 'Drafts' }))

    expect(await screen.findByText('Next week')).toBeTruthy()
    expect(screen.queryByText('Saved · Meals chosen: 3 · People: 2')).toBeNull()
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

  it('deletes a draft for good at its revision after the person confirms', async () => {
    respondWith({ drafts: [DRAFT] })
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const user = userEvent.setup()
    await renderPlans()
    await user.press(await screen.findByRole('tab', { name: 'Drafts' }))

    await user.press(
      await screen.findByRole('button', { name: 'Remove Next week' }),
    )
    expect(screen.getByText('Delete this draft?')).toBeTruthy()
    expect(
      screen.getByText(
        'The plan for Dec 7 – Dec 9 is deleted for good with its menu and shopping list. This cannot be undone.',
      ),
    ).toBeTruthy()
    await user.press(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({ message: 'Draft deleted.' }),
    )
    expect(apiClient.DELETE).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-9' }, query: { revision: 2 } },
    })
  })

  it('deletes a saved plan for good', async () => {
    respondWith({ saved: [planWith({ label: 'Week 50' })] })
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const user = userEvent.setup()
    await renderPlans()

    await user.press(
      await screen.findByRole('button', { name: 'Remove Week 50' }),
    )
    expect(screen.getByText('Delete this plan?')).toBeTruthy()
    await user.press(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({ message: 'Plan deleted.' }),
    )
    expect(apiClient.DELETE).toHaveBeenCalledWith('/api/v1/plans/{id}', {
      params: { path: { id: 'plan-1' }, query: { revision: 4 } },
    })
  })

  it('treats a plan that is already gone as deleted', async () => {
    respondWith({ saved: [planWith({ label: 'Week 50' })] })
    jest
      .mocked(apiClient.DELETE)
      .mockResolvedValue(apiError(404, 'PLAN_NOT_FOUND'))
    const user = userEvent.setup()
    await renderPlans()

    await user.press(
      await screen.findByRole('button', { name: 'Remove Week 50' }),
    )
    await user.press(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({ message: 'Plan deleted.' }),
    )
  })

  it('does not call a plan deleted when the server does not know the route', async () => {
    respondWith({ saved: [planWith({ label: 'Week 50' })] })
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiError(404, 'NOT_FOUND'))
    const user = userEvent.setup()
    await renderPlans()

    await user.press(
      await screen.findByRole('button', { name: 'Remove Week 50' }),
    )
    await user.press(screen.getByRole('button', { name: 'Delete' }))

    expect(
      await screen.findByText('We could not find what you were looking for.'),
    ).toBeTruthy()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('sends nothing when the person cancels', async () => {
    respondWith({ drafts: [DRAFT] })
    const user = userEvent.setup()
    await renderPlans()
    await user.press(await screen.findByRole('tab', { name: 'Drafts' }))

    await user.press(
      await screen.findByRole('button', { name: 'Remove Next week' }),
    )
    await user.press(screen.getByRole('button', { name: 'Cancel' }))

    expect(apiClient.DELETE).not.toHaveBeenCalled()
    expect(screen.queryByText('Delete this draft?')).toBeNull()
  })

  it('keeps a plan that changed elsewhere and says why', async () => {
    respondWith({ drafts: [DRAFT] })
    jest
      .mocked(apiClient.DELETE)
      .mockResolvedValue(apiError(409, 'PLAN_REVISION_CONFLICT'))
    const user = userEvent.setup()
    await renderPlans()
    await user.press(await screen.findByRole('tab', { name: 'Drafts' }))

    await user.press(
      await screen.findByRole('button', { name: 'Remove Next week' }),
    )
    await user.press(screen.getByRole('button', { name: 'Delete' }))

    expect(
      await screen.findByText(
        'This plan changed on another device. The list shows it as it is now, so you can try again.',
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
