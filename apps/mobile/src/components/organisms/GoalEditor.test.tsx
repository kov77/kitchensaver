import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useState } from 'react'

import type { EstimateInput, GoalEstimate } from '@/core/types'
import { renderWithQuery } from '@/test-utils/renderWithQuery'
import { ApiRequestError } from '@/utils/errors'

import { GoalEditor } from './GoalEditor'
import type { GoalEditorDraft, SavedGoal } from './goal/types'
import { createGoalEditorDraft, stepBackGoalDraft } from './goal/utils'

const MAINTENANCE: GoalEstimate = {
  estimatedMaintenanceKcal: 2275,
  methodology: 'National Academies DRI 2023',
  assumptions: ['MAINTENANCE_ENERGY_NOT_A_TARGET', 'SOME_FUTURE_CODE'],
  kcalSuggestions: [],
}

const LOSE: GoalEstimate = {
  ...MAINTENANCE,
  kcalSuggestions: [
    {
      pace: 'MODERATE',
      suggestedKcal: 1775,
      adjustmentKcal: -500,
      isLimited: false,
    },
    {
      pace: 'MILD',
      suggestedKcal: 1975,
      adjustmentKcal: -300,
      isLimited: false,
    },
  ],
}

const GAIN: GoalEstimate = {
  ...MAINTENANCE,
  kcalSuggestions: [
    { pace: 'MILD', suggestedKcal: 2575, adjustmentKcal: 300, isLimited: true },
  ],
}

const ANSWERS: Record<EstimateInput['goalType'], GoalEstimate> = {
  MAINTAIN: MAINTENANCE,
  LOSE,
  GAIN,
}

const onEstimate = jest.fn<Promise<GoalEstimate>, [EstimateInput]>()
const onSave = jest.fn()
let latestDraft: GoalEditorDraft | null = null

function Harness({
  savedGoal,
  saveErrorMessage,
}: {
  savedGoal: SavedGoal | null
  saveErrorMessage: string | null
}) {
  const [draft, setDraft] = useState(() =>
    createGoalEditorDraft(null, savedGoal),
  )
  latestDraft = draft
  return (
    <GoalEditor
      draft={draft}
      submitLabel="Save goal"
      isSaving={false}
      saveErrorMessage={saveErrorMessage}
      onDraftChange={setDraft}
      onEstimate={onEstimate}
      onSave={onSave}
    />
  )
}

async function renderEditor({
  savedGoal = null,
  saveErrorMessage = null,
}: { savedGoal?: SavedGoal | null; saveErrorMessage?: string | null } = {}) {
  await renderWithQuery(
    <Harness savedGoal={savedGoal} saveErrorMessage={saveErrorMessage} />,
  )
}

function press(role: 'radio' | 'button', name: string) {
  return userEvent.setup().press(screen.getByRole(role, { name }))
}

async function calculate({ height = '165', weight = '63' } = {}) {
  const user = userEvent.setup()
  await press('radio', 'Help me estimate')
  await user.type(screen.getByLabelText('Height (cm)'), height)
  await user.type(screen.getByLabelText('Weight (kg)'), weight)
  await press('radio', 'Low active')
  await press('radio', 'Female')
  await press('button', 'Calculate estimate')
}

function targetField() {
  return screen.getByLabelText('Your daily calorie goal (kcal)')
}

beforeEach(() => {
  jest.clearAllMocks()
  latestDraft = null
  onEstimate.mockImplementation(async ({ goalType }) => ANSWERS[goalType])
})

describe('GoalEditor manual mode', () => {
  it('asks only for the number and saves a new goal as a custom one', async () => {
    await renderEditor()
    await press('radio', 'I already know my daily calories')

    expect(screen.queryByText('What is the goal?')).toBeNull()
    await userEvent
      .setup()
      .type(screen.getByLabelText('Daily calories (kcal)'), '2100')
    await press('button', 'Save goal')

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        mode: 'MANUAL',
        goalType: 'CUSTOM',
        dailyKcal: 2100,
      }),
    )
  })

  it('needs the number before saving', async () => {
    await renderEditor()
    await press('radio', 'I already know my daily calories')

    await press('button', 'Save goal')

    expect(await screen.findByText('This field is required.')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('refuses calories outside the allowed range', async () => {
    await renderEditor()
    await press('radio', 'I already know my daily calories')

    await userEvent
      .setup()
      .type(screen.getByLabelText('Daily calories (kcal)'), '499')
    await press('button', 'Save goal')

    expect(
      await screen.findByText('Enter whole calories between 500 and 10,000.'),
    ).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('opens a saved goal with its number and keeps its meaning', async () => {
    await renderEditor({
      savedGoal: { mode: 'MANUAL', goalType: 'LOSE', dailyKcal: 1800 },
    })

    expect(screen.getByDisplayValue('1800')).toBeTruthy()
    await press('button', 'Save goal')

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        mode: 'MANUAL',
        goalType: 'LOSE',
        dailyKcal: 1800,
      }),
    )
  })

  it('keeps what was typed in each way when switching between them', async () => {
    await renderEditor()
    const user = userEvent.setup()
    await press('radio', 'I already know my daily calories')
    await user.type(screen.getByLabelText('Daily calories (kcal)'), '2100')
    await press('radio', 'Help me estimate')
    await user.type(screen.getByLabelText('Height (cm)'), '170')

    await press('radio', 'I already know my daily calories')
    expect(screen.getByDisplayValue('2100')).toBeTruthy()
    await press('radio', 'Help me estimate')

    expect(screen.getByDisplayValue('170')).toBeTruthy()
  })
})

describe('GoalEditor estimate mode', () => {
  it('asks for the maintenance first, with numbers and a decimal comma', async () => {
    await renderEditor()

    await calculate({ weight: '63,5' })

    expect(onEstimate).toHaveBeenCalledTimes(1)
    expect(onEstimate).toHaveBeenCalledWith({
      goalType: 'MAINTAIN',
      heightCm: 165,
      weightKg: 63.5,
      activityLevel: 'LOW_ACTIVE',
      formulaSex: 'FEMALE',
    })
  })

  it('does not ask the server for values outside the allowed range', async () => {
    await renderEditor()

    await calculate({ height: '50', weight: '500' })

    expect(
      await screen.findByText('Enter a height between 90 and 250 cm.'),
    ).toBeTruthy()
    expect(
      screen.getByText('Enter a weight between 20 and 400 kg.'),
    ).toBeTruthy()
    expect(onEstimate).not.toHaveBeenCalled()
  })

  it('shows the maintenance with its disclaimer, starts at maintain and fills that number', async () => {
    await renderEditor()

    await calculate()

    expect(await screen.findByText(/2,275/)).toBeTruthy()
    expect(
      screen.getByText(
        'This is an estimate for information only. It is not medical advice.',
      ),
    ).toBeTruthy()
    expect(
      screen.getByText(`• Other assumptions of the method apply.`),
    ).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Maintain weight' })).toBeChecked()
    expect(targetField().props.value).toBe('2275')
    expect(screen.queryByText('Pace')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change details' })).toBeNull()
  })

  it('asks again for a weight loss goal and fills the gentle suggestion with its calculation', async () => {
    await renderEditor()
    await calculate()
    await screen.findByText(/2,275/)

    await press('radio', 'Lose weight')

    await waitFor(() => expect(targetField().props.value).toBe('1975'))
    expect(onEstimate).toHaveBeenLastCalledWith(
      expect.objectContaining({ goalType: 'LOSE', heightCm: 165 }),
    )
    expect(
      screen.getByText(
        '2,275 kcal to keep your weight -300 kcal = 1,975 kcal a day.',
      ),
    ).toBeTruthy()
  })

  it('marks a typed number as the person own and drops the calculation', async () => {
    await renderEditor()
    await calculate()
    await press('radio', 'Lose weight')
    await waitFor(() => expect(targetField().props.value).toBe('1975'))

    await userEvent.setup().clear(targetField())
    await userEvent.setup().type(targetField(), '1900')

    expect(screen.getByText('Your own number.')).toBeTruthy()
    expect(screen.queryByText(/kcal to keep your weight -300/)).toBeNull()
    await press('button', 'Save goal')
    expect(onSave).toHaveBeenCalledWith({
      mode: 'ESTIMATED',
      goalType: 'LOSE',
      heightCm: 165,
      weightKg: 63,
      activityLevel: 'LOW_ACTIVE',
      formulaSex: 'FEMALE',
      dailyKcal: 1900,
    })
  })

  it('goes back to maintain without asking the server again', async () => {
    await renderEditor()
    await calculate()
    await press('radio', 'Lose weight')
    await waitFor(() => expect(targetField().props.value).toBe('1975'))

    await press('radio', 'Maintain weight')

    expect(targetField().props.value).toBe('2275')
    expect(onEstimate).toHaveBeenCalledTimes(2)
  })

  it('says when there is no suggestion and keeps the number', async () => {
    onEstimate.mockImplementation(async ({ goalType }) =>
      goalType === 'MAINTAIN' ? MAINTENANCE : { ...LOSE, kcalSuggestions: [] },
    )
    await renderEditor()
    await calculate()

    await press('radio', 'Lose weight')

    expect(
      await screen.findByText(
        'There is no suggestion for this goal. Type the daily calories you want.',
      ),
    ).toBeTruthy()
    expect(targetField().props.value).toBe('2275')
  })

  it('ignores an answer that arrives after another goal was chosen', async () => {
    let finishLose: (estimate: GoalEstimate) => void = () => undefined
    onEstimate.mockImplementation(({ goalType }) => {
      if (goalType === 'LOSE') {
        return new Promise((resolve) => {
          finishLose = resolve
        })
      }
      return Promise.resolve(ANSWERS[goalType])
    })
    await renderEditor()
    await calculate()
    await screen.findByText(/2,275/)

    await press('radio', 'Lose weight')
    await press('radio', 'Gain weight')
    await waitFor(() => expect(targetField().props.value).toBe('2575'))
    await act(async () => finishLose(LOSE))

    expect(targetField().props.value).toBe('2575')
    expect(screen.getByRole('radio', { name: 'Gain weight' })).toBeChecked()
  })

  it('ignores an answer that arrives after going back to maintain', async () => {
    let finishLose: (estimate: GoalEstimate) => void = () => undefined
    onEstimate.mockImplementation(({ goalType }) =>
      goalType === 'LOSE'
        ? new Promise((resolve) => {
            finishLose = resolve
          })
        : Promise.resolve(ANSWERS[goalType]),
    )
    await renderEditor()
    await calculate()
    await screen.findByText(/2,275/)

    await press('radio', 'Lose weight')
    await press('radio', 'Maintain weight')
    await act(async () => finishLose(LOSE))

    expect(targetField().props.value).toBe('2275')
    expect(screen.getByRole('radio', { name: 'Maintain weight' })).toBeChecked()
  })

  it('keeps a corrected number when the review is left and opened again', async () => {
    await renderEditor()
    await calculate()
    await press('radio', 'Lose weight')
    await waitFor(() => expect(targetField().props.value).toBe('1975'))
    await userEvent.setup().clear(targetField())
    await userEvent.setup().type(targetField(), '1900')

    const draft = latestDraft
    expect(draft).not.toBeNull()
    const previous = draft ? stepBackGoalDraft(draft) : null
    expect(previous?.isReviewing).toBe(false)
    expect(previous?.estimate?.targetKcal).toBe('1900')
    expect(previous?.estimate?.isOwnTarget).toBe(true)
  })

  it('keeps the previous goal and number when asking for a new goal fails', async () => {
    onEstimate.mockImplementation(async ({ goalType }) => {
      if (goalType === 'GAIN') throw new ApiRequestError(503)
      return ANSWERS[goalType]
    })
    await renderEditor()
    await calculate()
    await press('radio', 'Lose weight')
    await waitFor(() => expect(targetField().props.value).toBe('1975'))

    await press('radio', 'Gain weight')

    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Lose weight' })).toBeChecked()
    expect(targetField().props.value).toBe('1975')
    expect(screen.queryByText(/There is no suggestion/)).toBeNull()
    await press('button', 'Save goal')
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ goalType: 'LOSE', dailyKcal: 1975 }),
    )
  })

  it('clears a number error as soon as the number is changed', async () => {
    await renderEditor()
    await calculate()
    await screen.findByText(/2,275/)
    await userEvent.setup().clear(targetField())
    await userEvent.setup().type(targetField(), '400')
    await press('button', 'Save goal')
    expect(
      await screen.findByText('Enter whole calories between 500 and 10,000.'),
    ).toBeTruthy()

    await userEvent.setup().type(targetField(), '0')

    expect(
      screen.queryByText('Enter whole calories between 500 and 10,000.'),
    ).toBeNull()
  })

  it('shows a plain message and stays on the form when the estimate fails', async () => {
    onEstimate.mockRejectedValue(new ApiRequestError(503))
    await renderEditor()

    await calculate()

    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Calculate estimate' }),
    ).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('shows an error from the save request', async () => {
    await renderEditor({ saveErrorMessage: 'Could not save.' })

    expect(screen.getByText('Could not save.')).toBeTruthy()
  })
})
