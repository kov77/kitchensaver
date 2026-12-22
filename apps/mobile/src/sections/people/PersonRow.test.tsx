import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type { PersonListItem } from '@/api/types'
import { showToast } from '@/core/toast/toastStore'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { PersonRow } from './PersonRow'

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn() },
}))

jest.mock('@/core/toast/toastStore', () => ({ showToast: jest.fn() }))

const ANNA: PersonListItem = {
  id: 'person-1',
  name: 'Anna',
  age: 34,
  goal: { mode: 'MANUAL', goalType: 'CUSTOM', dailyKcal: 2000 },
  planReadiness: { ready: true, reasons: [] },
  archivedAt: null,
}

const PREVIEW = {
  personId: 'person-1',
  name: 'Anna',
  isLastProfile: false,
  plans: [
    {
      planId: 'plan-1',
      label: null,
      periodStart: '2026-12-21',
      days: 7,
      status: 'SAVED',
      revision: 3,
      mealCount: 21,
      outcome: 'KEEPS_MEALS',
    },
  ],
}

const onOpen = jest.fn()

async function renderRow() {
  await renderWithQuery(<PersonRow person={ANNA} onOpen={onOpen} />)
  return userEvent.setup()
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(apiClient.GET).mockResolvedValue(apiResult(200, PREVIEW))
})

describe('PersonRow', () => {
  it('opens the person from the row and from the pencil', async () => {
    const user = await renderRow()

    await user.press(screen.getByRole('button', { name: /^Anna, 34/ }))
    await user.press(screen.getByRole('button', { name: 'Edit Anna' }))

    expect(onOpen).toHaveBeenCalledTimes(2)
  })

  it('asks for the preview only when the trash is pressed', async () => {
    const user = await renderRow()
    expect(apiClient.GET).not.toHaveBeenCalled()

    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))

    expect(await screen.findByText('Delete “Anna”?')).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/people/{id}/removal-preview',
      { params: { path: { id: 'person-1' } } },
    )
    expect(
      screen.getByText(
        '21 December 2026 – 27 December 2026: the portions of Anna are removed, the meals stay.',
      ),
    ).toBeTruthy()
  })

  it('removes the person with the previewed revisions and says so', async () => {
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(204))
    const user = await renderRow()
    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))
    await screen.findByText('Delete “Anna”?')

    await user.press(screen.getByRole('button', { name: 'Delete permanently' }))

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({ message: 'Anna was deleted.' }),
    )
    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/people/{id}/remove', {
      params: { path: { id: 'person-1' } },
      body: { plans: [{ planId: 'plan-1', revision: 3 }] },
    })
  })

  it('keeps the dialog busy until the removal has finished', async () => {
    const answer: { send: (result: never) => void } = { send: () => undefined }
    jest.mocked(apiClient.POST).mockReturnValue(
      new Promise((resolve) => {
        answer.send = resolve
      }),
    )
    const user = await renderRow()
    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))
    await screen.findByText('Delete “Anna”?')

    await user.press(screen.getByRole('button', { name: 'Delete permanently' }))

    expect(
      screen.getByRole('button', { name: 'Delete permanently', busy: true }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    answer.send(apiResult(204))
    await waitFor(() => expect(screen.queryByText('Delete “Anna”?')).toBeNull())
    expect(showToast).toHaveBeenCalledWith({ message: 'Anna was deleted.' })
  })

  it('writes nothing when the dialog is cancelled', async () => {
    const user = await renderRow()
    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))
    await screen.findByText('Delete “Anna”?')

    await user.press(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByText('Delete “Anna”?')).toBeNull()
    expect(apiClient.POST).not.toHaveBeenCalled()
  })

  it('says why the preview could not be loaded', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(apiError(500, 'INTERNAL'))
    const user = await renderRow()

    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))

    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeTruthy()
    expect(screen.queryByText('Delete “Anna”?')).toBeNull()
  })

  it('asks for the preview again when the trash is pressed after a failure', async () => {
    jest
      .mocked(apiClient.GET)
      .mockResolvedValueOnce(apiError(500, 'INTERNAL'))
      .mockResolvedValue(apiResult(200, PREVIEW))
    const user = await renderRow()
    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))
    await screen.findByText('The server had a problem. Please try again.')

    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))

    expect(await screen.findByText('Delete “Anna”?')).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledTimes(2)
    expect(
      screen.queryByText('The server had a problem. Please try again.'),
    ).toBeNull()
  })

  it('asks for a fresh preview each time the dialog opens', async () => {
    const user = await renderRow()
    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))
    await screen.findByText('Delete “Anna”?')
    await user.press(screen.getByRole('button', { name: 'Cancel' }))

    await user.press(screen.getByRole('button', { name: 'Delete Anna' }))

    expect(await screen.findByText('Delete “Anna”?')).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledTimes(2)
  })
})
