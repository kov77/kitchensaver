import type { OnboardingBody } from '@/api/types'
import {
  ALLERGY_ANSWER,
  ANSWER_ALLERGY_STATUS,
} from '@/components/organisms/allergy/constants'
import type { AllergyAnswerValues } from '@/components/organisms/allergy/schemas'
import {
  buildAllergyItems,
  hasWarning,
} from '@/components/organisms/allergy/utils'
import type { GoalEditorDraft } from '@/components/organisms/goal/types'
import { stepBackGoalDraft } from '@/components/organisms/goal/utils'
import type { GoalDraft } from '@/core/types'
import { toIsoDate } from '@/utils/dates'
import { toSaveGoalBody } from '@/utils/goal'

import type { FlowAction, FlowState, Profile } from './types'

type ProfileSubmission = { name: string; dateOfBirth: Date }

function buildAllergies(
  values: AllergyAnswerValues,
): OnboardingBody['allergies'] {
  if (hasWarning(values.answer)) {
    return {
      status: ANSWER_ALLERGY_STATUS[values.answer],
      warningAcknowledged: true,
    }
  }
  if (values.answer !== ALLERGY_ANSWER.YES) {
    throw new Error('The allergy question must be answered')
  }
  return {
    status: 'HAS_ALLERGIES',
    items: buildAllergyItems(values),
  }
}

export function buildOnboardingBody(
  { name, dateOfBirth }: ProfileSubmission,
  goal: GoalDraft | null,
  allergies: AllergyAnswerValues,
): OnboardingBody {
  return {
    name,
    dateOfBirth: toIsoDate(dateOfBirth),
    ...(goal && { goal: toSaveGoalBody(goal) }),
    allergies: buildAllergies(allergies),
  }
}

function isSameDay(first: Date, second: Date) {
  return toIsoDate(first) === toIsoDate(second)
}

function keepGoalDraftFor(
  { goalDraft, profile }: FlowState,
  nextProfile: Profile,
): GoalEditorDraft {
  if (!profile || isSameDay(profile.dateOfBirth, nextProfile.dateOfBirth)) {
    return goalDraft
  }
  return { ...goalDraft, estimate: null, isReviewing: false }
}

export function onboardingFlowReducer(
  state: FlowState,
  action: FlowAction,
): FlowState {
  const { goalDraft, allergies } = state
  switch (action.type) {
    case 'profileSubmitted':
      return {
        step: 'goal',
        profile: action.profile,
        goalDraft: keepGoalDraftFor(state, action.profile),
        allergies,
      }
    case 'goalDraftChanged':
      return {
        ...state,
        goalDraft:
          typeof action.update === 'function'
            ? action.update(goalDraft)
            : action.update,
      }
    case 'goalChosen':
      if (state.step !== 'goal') return state
      return {
        step: 'allergies',
        profile: state.profile,
        goal: action.goal,
        goalDraft,
        allergies,
      }
    case 'allergiesChanged':
      return { ...state, allergies: action.allergies }
    case 'back':
      return goBackInFlow(state)
  }
}

function goBackInFlow(state: FlowState): FlowState {
  const { goalDraft, allergies } = state
  if (state.step === 'allergies') {
    return { step: 'goal', profile: state.profile, goalDraft, allergies }
  }
  if (state.step !== 'goal') return state
  const previousGoalDraft = stepBackGoalDraft(goalDraft)
  if (previousGoalDraft) return { ...state, goalDraft: previousGoalDraft }
  return { step: 'profile', profile: state.profile, goalDraft, allergies }
}
