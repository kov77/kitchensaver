import { useMutation } from '@tanstack/react-query'
import { type Dispatch, type SetStateAction, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ChoiceField } from '@/components/molecules/ChoiceField'
import { FormMessage } from '@/components/molecules/FormMessage'
import type {
  BodyParameters,
  EstimatedGoalType,
  EstimateInput,
  GoalDraft,
  GoalEstimate,
} from '@/core/types'
import { getErrorMessage } from '@/utils/errors'

import { EstimateInputsForm } from './goal/EstimateInputsForm'
import { EstimateReview } from './goal/EstimateReview'
import { ManualGoalForm } from './goal/ManualGoalForm'
import { DEFAULT_ESTIMATED_GOAL_TYPE, GOAL_MODE } from './goal/constants'
import type { GoalEditorDraft } from './goal/types'
import {
  applySuggestion,
  chooseMaintenance,
  pickSuggestion,
  startEstimate,
  toEstimateKey,
} from './goal/utils'

type RequestHandlers = {
  apply: (result: GoalEstimate) => void
  revert?: () => void
}

type GoalEditorProps = {
  draft: GoalEditorDraft
  submitLabel: string
  isSaving: boolean
  saveErrorMessage: string | null
  onDraftChange: Dispatch<SetStateAction<GoalEditorDraft>>
  onEstimate: (input: EstimateInput) => Promise<GoalEstimate>
  onSave: (goal: GoalDraft) => void
}

export function GoalEditor({
  draft,
  submitLabel,
  isSaving,
  saveErrorMessage,
  onDraftChange,
  onEstimate,
  onSave,
}: GoalEditorProps) {
  const { t } = useTranslation('goal')
  const latestRequestKey = useRef<string | null>(null)
  const {
    mutate: estimate,
    error: estimateError,
    variables: estimateRequest,
    isPending: isEstimating,
    reset: resetEstimate,
  } = useMutation({
    meta: { skipGlobalError: true },
    mutationFn: (input: EstimateInput) => onEstimate(input),
  })
  const { mode, manualKcal, manualGoalType, bodyValues, isReviewing } = draft
  const modeOptions = [
    { value: GOAL_MODE.MANUAL, label: t('editor-mode-manual') },
    { value: GOAL_MODE.ESTIMATED, label: t('editor-mode-estimate') },
  ]
  const failedGoalType = estimateError ? estimateRequest?.goalType : undefined
  const estimateErrorMessage = estimateError
    ? getErrorMessage(estimateError)
    : null
  const inputsErrorMessage =
    failedGoalType === DEFAULT_ESTIMATED_GOAL_TYPE ? estimateErrorMessage : null
  const reviewErrorMessage =
    failedGoalType !== undefined &&
    failedGoalType !== DEFAULT_ESTIMATED_GOAL_TYPE
      ? estimateErrorMessage
      : null

  const request = (
    parameters: BodyParameters,
    goalType: EstimatedGoalType,
    { apply, revert }: RequestHandlers,
  ) => {
    const key = toEstimateKey(parameters, goalType)
    latestRequestKey.current = key
    resetEstimate()
    estimate(
      { ...parameters, goalType },
      {
        onSuccess: (result) => {
          if (latestRequestKey.current === key) apply(result)
        },
        onError: () => {
          if (latestRequestKey.current === key) revert?.()
        },
      },
    )
  }

  const calculate = (parameters: BodyParameters) =>
    request(parameters, DEFAULT_ESTIMATED_GOAL_TYPE, {
      apply: (maintenance) =>
        onDraftChange((current) => ({
          ...current,
          estimate: startEstimate(parameters, maintenance),
          isReviewing: true,
        })),
    })

  const changeGoalType = (goalType: EstimatedGoalType) => {
    const { estimate: previous } = draft
    if (!previous) return
    if (goalType === DEFAULT_ESTIMATED_GOAL_TYPE) {
      latestRequestKey.current = null
      resetEstimate()
      onDraftChange((current) => ({
        ...current,
        estimate: chooseMaintenance(previous),
      }))
      return
    }
    onDraftChange((current) => ({
      ...current,
      estimate: { ...previous, goalType, suggestion: null },
    }))
    request(previous.parameters, goalType, {
      apply: (result) =>
        onDraftChange((latest) =>
          latest.estimate
            ? {
                ...latest,
                estimate: applySuggestion(
                  latest.estimate,
                  goalType,
                  pickSuggestion(result),
                ),
              }
            : latest,
        ),
      revert: () =>
        onDraftChange((latest) => ({ ...latest, estimate: previous })),
    })
  }

  return (
    <>
      <ChoiceField
        label={t('editor-mode-label')}
        options={modeOptions}
        value={mode}
        onChange={(nextMode) =>
          onDraftChange((current) => ({ ...current, mode: nextMode }))
        }
      />
      {mode === GOAL_MODE.MANUAL ? (
        <ManualGoalForm
          dailyKcal={manualKcal}
          goalType={manualGoalType}
          submitLabel={submitLabel}
          isSaving={isSaving}
          onChange={(text) =>
            onDraftChange((current) => ({ ...current, manualKcal: text }))
          }
          onSubmit={onSave}
        />
      ) : null}
      {mode === GOAL_MODE.ESTIMATED && !isReviewing ? (
        <EstimateInputsForm
          values={bodyValues}
          errorMessage={inputsErrorMessage}
          isEstimating={isEstimating}
          onChange={(values) =>
            onDraftChange((current) => ({ ...current, bodyValues: values }))
          }
          onSubmit={calculate}
        />
      ) : null}
      {mode === GOAL_MODE.ESTIMATED && isReviewing && draft.estimate ? (
        <EstimateReview
          estimate={draft.estimate}
          isUpdating={isEstimating}
          errorMessage={reviewErrorMessage}
          submitLabel={submitLabel}
          isSaving={isSaving}
          onGoalTypeChange={changeGoalType}
          onTargetChange={(targetKcal) =>
            onDraftChange((current) =>
              current.estimate
                ? {
                    ...current,
                    estimate: {
                      ...current.estimate,
                      targetKcal,
                      isOwnTarget: true,
                    },
                  }
                : current,
            )
          }
          onSubmit={(dailyKcal) => {
            const { estimate: reviewed } = draft
            if (!reviewed) return
            onSave({
              mode: 'ESTIMATED',
              ...reviewed.parameters,
              goalType: reviewed.goalType,
              dailyKcal,
            })
          }}
        />
      ) : null}
      {saveErrorMessage ? <FormMessage message={saveErrorMessage} /> : null}
    </>
  )
}
