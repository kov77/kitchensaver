import { EMPTY_ALLERGY_ANSWER } from '@/components/organisms/allergy/constants'
import { createGoalEditorDraft } from '@/components/organisms/goal/utils'

import type { FlowState } from './types'

export const INITIAL_FLOW_STATE: FlowState = {
  step: 'profile',
  profile: null,
  goalDraft: createGoalEditorDraft(null, null),
  allergies: EMPTY_ALLERGY_ANSWER,
}
