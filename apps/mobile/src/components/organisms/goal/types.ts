import type {
  BodyParameters,
  EstimatedGoalType,
  GoalEstimate,
  GoalType,
  KcalSuggestion,
} from '@/core/types'

import type { BodyParametersValues } from '../body/schemas'
import type { GOAL_MODE } from './constants'

export type GoalMode = (typeof GOAL_MODE)[keyof typeof GOAL_MODE]

export type EstimateDraft = {
  parameters: BodyParameters
  maintenance: GoalEstimate
  goalType: EstimatedGoalType
  suggestion: KcalSuggestion | null
  targetKcal: string
  isOwnTarget: boolean
}

export type GoalEditorDraft = {
  mode: GoalMode | null
  manualKcal: string
  manualGoalType: GoalType
  bodyValues: BodyParametersValues
  estimate: EstimateDraft | null
  isReviewing: boolean
}

export type SavedGoal = {
  mode: GoalMode
  goalType: GoalType
  dailyKcal: number
}
