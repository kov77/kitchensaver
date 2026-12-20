import type {
  BodyParameters,
  EstimatedGoalType,
  GoalEstimate,
  KcalSuggestion,
} from '@/core/types'

import { toBodyParametersValues } from '../body/utils'
import {
  ASSUMPTION_KEYS,
  DEFAULT_ESTIMATED_GOAL_TYPE,
  GOAL_MODE,
  NEW_MANUAL_GOAL_TYPE,
  PREFERRED_PACE,
  UNKNOWN_ASSUMPTION_KEY,
} from './constants'
import type { EstimateDraft, GoalEditorDraft, SavedGoal } from './types'

export function getAssumptionKey(assumption: string) {
  const known = ASSUMPTION_KEYS.find(({ code }) => code === assumption)
  return known?.key ?? UNKNOWN_ASSUMPTION_KEY
}

export function formatSignedKcal(kcal: number) {
  return kcal.toLocaleString('en-US', { signDisplay: 'exceptZero' })
}

export function createGoalEditorDraft(
  savedParameters: BodyParameters | null,
  savedGoal: SavedGoal | null,
): GoalEditorDraft {
  return {
    mode: savedGoal?.mode ?? null,
    manualKcal: savedGoal ? String(savedGoal.dailyKcal) : '',
    manualGoalType: savedGoal?.goalType ?? NEW_MANUAL_GOAL_TYPE,
    bodyValues: toBodyParametersValues(savedParameters),
    estimate: null,
    isReviewing: false,
  }
}

export function stepBackGoalDraft(
  draft: GoalEditorDraft,
): GoalEditorDraft | null {
  const isOnReview = draft.mode === GOAL_MODE.ESTIMATED && draft.isReviewing
  return isOnReview ? { ...draft, isReviewing: false } : null
}

export function pickSuggestion({ kcalSuggestions }: GoalEstimate) {
  return (
    kcalSuggestions.find(({ pace }) => pace === PREFERRED_PACE) ??
    kcalSuggestions[0] ??
    null
  )
}

export function startEstimate(
  parameters: BodyParameters,
  maintenance: GoalEstimate,
): EstimateDraft {
  return {
    parameters,
    maintenance,
    goalType: DEFAULT_ESTIMATED_GOAL_TYPE,
    suggestion: null,
    targetKcal: String(maintenance.estimatedMaintenanceKcal),
    isOwnTarget: false,
  }
}

export function chooseMaintenance(estimate: EstimateDraft): EstimateDraft {
  return startEstimate(estimate.parameters, estimate.maintenance)
}

export function applySuggestion(
  estimate: EstimateDraft,
  goalType: EstimatedGoalType,
  suggestion: KcalSuggestion | null,
): EstimateDraft {
  if (!suggestion) return { ...estimate, goalType, suggestion: null }
  return {
    ...estimate,
    goalType,
    suggestion,
    targetKcal: String(suggestion.suggestedKcal),
    isOwnTarget: false,
  }
}

export function toEstimateKey(
  parameters: BodyParameters,
  goalType: EstimatedGoalType,
) {
  return JSON.stringify({ ...parameters, goalType })
}
