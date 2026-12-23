import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { BackHandler } from 'react-native'

import { apiClient } from '@/api/apiClient'
import type { PersonListItem } from '@/api/types'
import { apiResult } from '@/test-utils/apiResult'
import { getPeopleListKey } from '@/api/queryKeys'
import {
  createTestQueryClient,
  renderWithQuery,
} from '@/test-utils/renderWithQuery'

import { PeopleStep } from './PeopleStep'
import type { ParticipantDrafts, PeopleDraft } from './types'

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn() },
}))

const READY: PersonListItem = {
  id: 'person-1',
  name: 'Max',
  age: 34,
  goal: { mode: 'MANUAL', goalType: 'MAINTAIN', dailyKcal: 2100 },
  planReadiness: { ready: true, reasons: [] },
  archivedAt: null,
}

const NOT_READY: PersonListItem = {
  id: 'person-2',
  name: 'Alena',
  age: 29,
  goal: null,
  planReadiness: { ready: false, reasons: ['MISSING_GOAL'] },
  archivedAt: null,
}

const SECOND_READY: PersonListItem = {
  ...READY,
  id: 'person-3',
  name: 'Olga',
  age: 41,
}

const KCAL_LABEL = 'Calories for this plan (optional)'

function peopleDraft(participants: ParticipantDrafts = {}): PeopleDraft {
  return { participants, hasExtraPortions: false, extraPortions: 1 }
}

function renderPeopleStep(
  initialPeople: PeopleDraft,
  queryClient = createTestQueryClient(),
) {
  const onNext = jest.fn()
  const onExit = jest.fn()
  const rendered = renderWithQuery(
    <PeopleStep
      initialPeople={initialPeople}
      exitLabel="Back"
      onNext={onNext}
      onExit={onExit}
    />,
    queryClient,
  )
  return { rendered, onNext, onExit }
}

async function renderStep(people: PersonListItem[], initial = peopleDraft()) {
  jest.mocked(apiClient.GET).mockResolvedValue(apiResult(200, people))
  const { rendered, onNext, onExit } = renderPeopleStep(initial)
  await rendered
  return { onNext, onExit, user: userEvent.setup() }
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('PeopleStep', () => {
  it('asks only for active people and shows the step', async () => {
    await renderStep([READY])

    expect(await screen.findByText('Max · 34')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Who is eating?' })).toBeTruthy()
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/people', {
      params: { query: { status: 'active' } },
    })
  })

  it('does not let a person who is not ready join and says why', async () => {
    const { onNext, user } = await renderStep([READY, NOT_READY])

    const notReady = await screen.findByRole('checkbox', { name: /^Alena, 29/ })
    await user.press(notReady)

    expect(notReady.props.accessibilityState).toMatchObject({
      checked: false,
      disabled: true,
    })
    expect(
      screen.getByText('Not ready to plan: add a daily calorie goal'),
    ).toBeTruthy()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('stays on the step until a person is picked and says so', async () => {
    const { onNext, user } = await renderStep([READY])

    await user.press(await screen.findByRole('button', { name: 'Next' }))

    expect(
      await screen.findByText(
        'Pick at least one person. Extra portions are added on top of a person.',
      ),
    ).toBeTruthy()
    expect(onNext).not.toHaveBeenCalled()

    await user.press(screen.getByRole('checkbox', { name: /^Max, 34/ }))

    await waitFor(() =>
      expect(
        screen.queryByText(/Extra portions are added on top of a person/),
      ).toBeNull(),
    )
  })

  it.each([0, 2])(
    'does not accept %i extra portions without a person',
    async (extraPortions) => {
      const { onNext, user } = await renderStep([READY], {
        participants: {},
        hasExtraPortions: extraPortions > 0,
        extraPortions: Math.max(extraPortions, 1),
      })

      await user.press(await screen.findByRole('button', { name: 'Next' }))

      expect(
        await screen.findByText(/Extra portions are added on top of a person/),
      ).toBeTruthy()
      expect(onNext).not.toHaveBeenCalled()
    },
  )

  it('adds extra portions on top of a person and explains they are not checked', async () => {
    const { onNext, user } = await renderStep([READY])
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))
    expect(screen.queryByText('Extra portions')).toBeNull()

    await user.press(
      screen.getByRole('checkbox', { name: 'Add extra portions for guests' }),
    )
    await user.press(
      screen.getByRole('button', { name: 'More extra portions' }),
    )
    await user.press(screen.getByRole('button', { name: 'Next' }))

    expect(
      screen.getByText(
        'Plain portions on top of the people above: no personal calories and no allergy check.',
      ),
    ).toBeTruthy()
    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith({
        participants: { 'person-1': { isSelected: true, kcal: '' } },
        hasExtraPortions: true,
        extraPortions: 2,
      }),
    )
  })

  it('shows the calorie field only for a selected person', async () => {
    const { user } = await renderStep([READY])
    const card = await screen.findByRole('checkbox', { name: /^Max, 34/ })
    expect(screen.queryByLabelText(KCAL_LABEL)).toBeNull()

    await user.press(card)

    expect(screen.getByLabelText(KCAL_LABEL)).toBeTruthy()
    expect(
      screen.getByPlaceholderText('Profile goal: 2,100 kcal/day'),
    ).toBeTruthy()
    expect(
      screen.getByText('Only for this plan. The profile goal stays the same.'),
    ).toBeTruthy()
    await user.press(card)
    expect(screen.queryByLabelText(KCAL_LABEL)).toBeNull()
  })

  it('submits the selection with the typed calories', async () => {
    const { onNext, user } = await renderStep([READY])
    await user.press(await screen.findByRole('checkbox', { name: /^Max, 34/ }))

    await user.type(screen.getByLabelText(KCAL_LABEL), '1800')
    await user.press(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith(
        peopleDraft({ 'person-1': { isSelected: true, kcal: '1800' } }),
      ),
    )
  })

  it.each(['abc', '499', '10001', '1800.5'])(
    'refuses the calories %j',
    async (kcal) => {
      const { onNext, user } = await renderStep([READY])
      await user.press(
        await screen.findByRole('checkbox', { name: /^Max, 34/ }),
      )

      await user.type(screen.getByLabelText(KCAL_LABEL), kcal)
      await user.press(screen.getByRole('button', { name: 'Next' }))

      expect(
        await screen.findByText('Enter whole calories between 500 and 10,000.'),
      ).toBeTruthy()
      expect(onNext).not.toHaveBeenCalled()
    },
  )

  it('keeps an earlier choice when the step is opened again', async () => {
    await renderStep([READY], {
      participants: { 'person-1': { isSelected: true, kcal: '1900' } },
      hasExtraPortions: true,
      extraPortions: 3,
    })

    expect(await screen.findByDisplayValue('1900')).toBeTruthy()
    expect(
      screen.getByRole('checkbox', { name: /^Max, 34/ }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    expect(screen.getByText('3')).toBeTruthy()
  })

  it('says a profile is needed when there is none', async () => {
    await renderStep([])

    expect(
      await screen.findByText(
        'There are no active profiles yet. Add a profile in People to plan meals.',
      ),
    ).toBeTruthy()
  })

  it('offers a retry when the people cannot be loaded', async () => {
    jest.mocked(apiClient.GET).mockResolvedValue(apiResult(500))
    await renderPeopleStep(peopleDraft()).rendered

    expect(
      await screen.findByRole('button', { name: 'Try again' }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  })

  it('leaves the step with the chevron and with hardware Back', async () => {
    const backSpy = jest.spyOn(BackHandler, 'addEventListener')
    const { onExit, user } = await renderStep([READY])

    await user.press(await screen.findByRole('button', { name: 'Back' }))
    let handled = false
    await act(async () => {
      handled =
        backSpy.mock.calls.at(-1)?.[1]?.({
          type: 'hardwareBackPress',
          timeStamp: 0,
        }) ?? false
    })

    expect(handled).toBe(true)
    expect(onExit).toHaveBeenCalledTimes(2)
    backSpy.mockRestore()
  })

  it('follows the people when the list changes after the first render', async () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(getPeopleListKey('active'), [READY, SECOND_READY])
    jest.mocked(apiClient.GET).mockResolvedValue(apiResult(200, [SECOND_READY]))
    const { rendered, onNext } = renderPeopleStep(peopleDraft(), queryClient)
    await rendered
    const user = userEvent.setup()

    await waitFor(() => expect(screen.queryByText('Max · 34')).toBeNull())
    await user.press(screen.getByRole('checkbox', { name: /^Olga, 41/ }))
    await user.press(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith(
        peopleDraft({ 'person-3': { isSelected: true, kcal: '' } }),
      ),
    )
  })

  it('does not keep a selection of a person who is not ready any more', async () => {
    const { onNext, user } = await renderStep(
      [READY, NOT_READY],
      peopleDraft({
        'person-1': { isSelected: true, kcal: '' },
        'person-2': { isSelected: true, kcal: '1800' },
      }),
    )

    await user.press(await screen.findByRole('button', { name: 'Next' }))

    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith(
        peopleDraft({
          'person-1': { isSelected: true, kcal: '' },
          'person-2': { isSelected: false, kcal: '1800' },
        }),
      ),
    )
  })

  it('drops a remembered person who is not in the list any more', async () => {
    const { onNext, user } = await renderStep(
      [READY],
      peopleDraft({ 'person-9': { isSelected: true, kcal: '' } }),
    )

    await user.press(await screen.findByRole('button', { name: 'Next' }))

    expect(
      await screen.findByText(/Extra portions are added on top of a person/),
    ).toBeTruthy()
    expect(onNext).not.toHaveBeenCalled()
  })
})
