import { ALLERGY_ANSWER } from '@/components/organisms/allergy/constants'
import type { AllergyAnswerValues } from '@/components/organisms/allergy/schemas'
import type { GoalEditorDraft } from '@/components/organisms/goal/types'

import { INITIAL_FLOW_STATE } from './constants'
import type { FlowState } from './types'
import { buildOnboardingBody, onboardingFlowReducer } from './utils'

const PROFILE = { name: 'Alex', dateOfBirth: new Date(1990, 4, 15) }

function allergies(
  overrides: Partial<AllergyAnswerValues>,
): AllergyAnswerValues {
  return { answer: null, allergens: [], otherLabel: '', ...overrides }
}

describe('buildOnboardingBody', () => {
  it('sends the date of birth as a calendar date', () => {
    const body = buildOnboardingBody(
      PROFILE,
      null,
      allergies({ answer: ALLERGY_ANSWER.NO }),
    )

    expect(body.dateOfBirth).toBe('1990-05-15')
    expect(body.name).toBe('Alex')
  })

  it('leaves the goal out when it was skipped', () => {
    const body = buildOnboardingBody(
      PROFILE,
      null,
      allergies({ answer: ALLERGY_ANSWER.NO }),
    )

    expect(body).not.toHaveProperty('goal')
  })

  it('includes a goal the user set', () => {
    const body = buildOnboardingBody(
      PROFILE,
      { mode: 'MANUAL', goalType: 'MAINTAIN', dailyKcal: 2200 },
      allergies({ answer: ALLERGY_ANSWER.NO }),
    )

    expect(body.goal).toEqual({
      mode: 'MANUAL',
      goalType: 'MAINTAIN',
      dailyKcal: 2200,
    })
  })

  it('lists the chosen allergens and the custom one with its label', () => {
    const body = buildOnboardingBody(
      PROFILE,
      null,
      allergies({
        answer: ALLERGY_ANSWER.YES,
        allergens: ['MILK', 'OTHER'],
        otherLabel: 'Kiwi',
      }),
    )

    expect(body.allergies).toEqual({
      status: 'HAS_ALLERGIES',
      items: [
        { allergenCode: 'MILK' },
        { allergenCode: 'OTHER', customLabel: 'Kiwi' },
      ],
    })
  })

  it.each([
    [ALLERGY_ANSWER.NO, 'NONE'],
    [ALLERGY_ANSWER.UNKNOWN, 'UNKNOWN'],
  ] as const)(
    'records %s together with the acknowledged warning',
    (answer, status) => {
      expect(
        buildOnboardingBody(PROFILE, null, allergies({ answer })).allergies,
      ).toEqual({
        status,
        warningAcknowledged: true,
      })
    },
  )

  it('refuses to build a request while the allergy question is unanswered', () => {
    expect(() =>
      buildOnboardingBody(PROFILE, null, allergies({ answer: null })),
    ).toThrow()
  })
})

describe('onboardingFlowReducer', () => {
  const GOAL = { mode: 'MANUAL', goalType: 'CUSTOM', dailyKcal: 2000 } as const
  const START = INITIAL_FLOW_STATE
  const REVIEWED_DRAFT: GoalEditorDraft = {
    ...START.goalDraft,
    mode: 'ESTIMATED',
    isReviewing: true,
    estimate: {
      parameters: {
        heightCm: 170,
        weightKg: 70,
        activityLevel: 'ACTIVE',
        formulaSex: 'FEMALE',
      },
      maintenance: {
        estimatedMaintenanceKcal: 2300,
        methodology: 'DRI',
        assumptions: [],
        kcalSuggestions: [],
      },
      goalType: 'LOSE',
      suggestion: null,
      targetKcal: '1900',
      isOwnTarget: true,
    },
  }

  function atGoal(goalDraft = START.goalDraft): FlowState {
    return onboardingFlowReducer(
      { ...START, goalDraft },
      { type: 'profileSubmitted', profile: PROFILE },
    )
  }

  it('moves from the profile to the goal step with the profile', () => {
    expect(atGoal()).toEqual({ ...START, step: 'goal', profile: PROFILE })
  })

  it('moves from the goal to the allergy step with the chosen goal', () => {
    expect(
      onboardingFlowReducer(atGoal(), { type: 'goalChosen', goal: GOAL }),
    ).toMatchObject({ step: 'allergies', profile: PROFILE, goal: GOAL })
  })

  it('keeps no goal when the step was skipped', () => {
    expect(
      onboardingFlowReducer(atGoal(), { type: 'goalChosen', goal: null }),
    ).toMatchObject({ step: 'allergies', goal: null })
  })

  it('ignores a goal that arrives outside the goal step', () => {
    expect(
      onboardingFlowReducer(START, { type: 'goalChosen', goal: GOAL }),
    ).toBe(START)
  })

  it('applies a goal draft change given as a value or as an update', () => {
    const changed = onboardingFlowReducer(atGoal(), {
      type: 'goalDraftChanged',
      update: { ...START.goalDraft, manualKcal: '2100' },
    })
    const updated = onboardingFlowReducer(changed, {
      type: 'goalDraftChanged',
      update: (draft) => ({ ...draft, mode: 'MANUAL' }),
    })

    expect(updated.goalDraft).toMatchObject({
      manualKcal: '2100',
      mode: 'MANUAL',
    })
  })

  it('returns from the allergies to the last goal view with everything kept', () => {
    const answers = allergies({
      answer: ALLERGY_ANSWER.YES,
      allergens: ['MILK'],
    })
    const allergiesStep = onboardingFlowReducer(
      onboardingFlowReducer(atGoal(REVIEWED_DRAFT), {
        type: 'goalChosen',
        goal: GOAL,
      }),
      { type: 'allergiesChanged', allergies: answers },
    )

    const back = onboardingFlowReducer(allergiesStep, { type: 'back' })

    expect(back.step).toBe('goal')
    expect(back.goalDraft).toBe(REVIEWED_DRAFT)
    expect(back.allergies).toEqual(answers)
  })

  it('leaves the review for the inputs before leaving the goal step', () => {
    const fromReview = onboardingFlowReducer(atGoal(REVIEWED_DRAFT), {
      type: 'back',
    })
    const fromInputs = onboardingFlowReducer(fromReview, { type: 'back' })

    expect(fromReview.step).toBe('goal')
    expect(fromReview.goalDraft.isReviewing).toBe(false)
    expect(fromReview.goalDraft.estimate?.targetKcal).toBe('1900')
    expect(fromInputs).toMatchObject({ step: 'profile', profile: PROFILE })
  })

  it('drops the estimate when the date of birth changes, keeping the inputs', () => {
    const profileAgain = onboardingFlowReducer(
      onboardingFlowReducer(atGoal(REVIEWED_DRAFT), { type: 'back' }),
      { type: 'back' },
    )

    const sameDate = onboardingFlowReducer(profileAgain, {
      type: 'profileSubmitted',
      profile: { ...PROFILE, name: 'Other name' },
    })
    const newDate = onboardingFlowReducer(profileAgain, {
      type: 'profileSubmitted',
      profile: { ...PROFILE, dateOfBirth: new Date(1980, 0, 1) },
    })

    expect(sameDate.goalDraft.estimate).not.toBeNull()
    expect(newDate.goalDraft.estimate).toBeNull()
    expect(newDate.goalDraft.mode).toBe('ESTIMATED')
  })

  it('stays on the first step when going back from it', () => {
    expect(onboardingFlowReducer(START, { type: 'back' })).toBe(START)
  })
})
