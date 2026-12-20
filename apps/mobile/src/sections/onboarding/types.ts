import type { SetStateAction } from 'react'

import type { AllergyAnswerValues } from '@/components/organisms/allergy/schemas'
import type { GoalEditorDraft } from '@/components/organisms/goal/types'
import type { GoalDraft } from '@/core/types'

export type Profile = { name: string; dateOfBirth: Date }

type FlowDraft = {
  goalDraft: GoalEditorDraft
  allergies: AllergyAnswerValues
}

export type FlowState = FlowDraft &
  (
    | { step: 'profile'; profile: Profile | null }
    | { step: 'goal'; profile: Profile }
    | { step: 'allergies'; profile: Profile; goal: GoalDraft | null }
  )

export type FlowAction =
  | { type: 'profileSubmitted'; profile: Profile }
  | { type: 'goalDraftChanged'; update: SetStateAction<GoalEditorDraft> }
  | { type: 'goalChosen'; goal: GoalDraft | null }
  | { type: 'allergiesChanged'; allergies: AllergyAnswerValues }
  | { type: 'back' }
