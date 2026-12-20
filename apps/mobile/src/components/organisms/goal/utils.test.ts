import {
  createGoalEditorDraft,
  getAssumptionKey,
  pickSuggestion,
  stepBackGoalDraft,
} from './utils'

describe('getAssumptionKey', () => {
  it('finds the text of a known assumption', () => {
    expect(getAssumptionKey('AGE_IN_COMPLETED_YEARS')).toBe(
      'assumptions-AGE_IN_COMPLETED_YEARS',
    )
  })

  it('falls back to a general text for an unknown assumption', () => {
    expect(getAssumptionKey('SOMETHING_NEW')).toBe('assumptions-unknown')
  })
})

describe('createGoalEditorDraft', () => {
  it('starts a new goal with nothing chosen and a custom manual meaning', () => {
    expect(createGoalEditorDraft(null, null)).toEqual({
      mode: null,
      manualKcal: '',
      manualGoalType: 'CUSTOM',
      bodyValues: {
        heightCm: '',
        weightKg: '',
        activityLevel: null,
        formulaSex: null,
      },
      estimate: null,
      isReviewing: false,
    })
  })

  it('opens a saved goal with its way, number and meaning', () => {
    expect(
      createGoalEditorDraft(null, {
        mode: 'ESTIMATED',
        goalType: 'GAIN',
        dailyKcal: 2600,
      }),
    ).toMatchObject({
      mode: 'ESTIMATED',
      manualKcal: '2600',
      manualGoalType: 'GAIN',
    })
  })
})

describe('pickSuggestion', () => {
  const suggestion = (pace: 'MILD' | 'MODERATE', suggestedKcal: number) => ({
    pace,
    suggestedKcal,
    adjustmentKcal: 0,
    isLimited: false,
  })
  const estimate = {
    estimatedMaintenanceKcal: 2000,
    methodology: 'DRI',
    assumptions: [],
  }

  it('prefers the gentle pace wherever it is listed', () => {
    expect(
      pickSuggestion({
        ...estimate,
        kcalSuggestions: [
          suggestion('MODERATE', 1500),
          suggestion('MILD', 1700),
        ],
      })?.suggestedKcal,
    ).toBe(1700)
  })

  it('takes the first one without a gentle pace and nothing without any', () => {
    expect(
      pickSuggestion({
        ...estimate,
        kcalSuggestions: [suggestion('MODERATE', 1500)],
      })?.suggestedKcal,
    ).toBe(1500)
    expect(pickSuggestion({ ...estimate, kcalSuggestions: [] })).toBeNull()
  })
})

describe('stepBackGoalDraft', () => {
  const reviewing = {
    ...createGoalEditorDraft(null, null),
    mode: 'ESTIMATED' as const,
    isReviewing: true,
  }

  it('leaves the estimate review for the measurements', () => {
    expect(stepBackGoalDraft(reviewing)?.isReviewing).toBe(false)
  })

  it('has nothing to undo once the manual way is shown, even after a review', () => {
    expect(stepBackGoalDraft({ ...reviewing, mode: 'MANUAL' })).toBeNull()
  })

  it('has nothing to undo on the measurements', () => {
    expect(stepBackGoalDraft({ ...reviewing, isReviewing: false })).toBeNull()
  })
})
