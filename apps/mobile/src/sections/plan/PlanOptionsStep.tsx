import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlanCandidates } from '@/api/queries/usePlanCandidates'
import { useReloadPlan } from '@/api/queries/useReloadPlan'
import { useSavePlan } from '@/api/queries/useSavePlan'
import { useSelectCandidate } from '@/api/queries/useSelectCandidate'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { FormMessage } from '@/components/molecules/FormMessage'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { getErrorMessage, isRevisionConflictError } from '@/utils/errors'

import { CandidateCard } from './CandidateCard'
import { MEAL_LABEL_KEYS } from './constants'
import type { DraftPlan } from './types'
import { countExcluded, findSlotMealId } from './utils'

type StoredMeal = {
  candidateId: string
  revision: number
}

type PlanOptionsStepProps = {
  plan: DraftPlan
  isLeaving: boolean
  leaveError: unknown
  onRevised: (revision: number) => void
  onSaved: (mealId: string | null) => void
  onActionStart: () => void
  onChangeSettings: () => void
}

export function PlanOptionsStep({
  plan,
  isLeaving,
  leaveError,
  onRevised,
  onSaved,
  onActionStart,
  onChangeSettings,
}: PlanOptionsStepProps) {
  const { t } = useTranslation('plan')
  const { id: planId, revision, slot } = plan
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [storedMeal, setStoredMeal] = useState<StoredMeal | null>(null)
  const candidatesQuery = usePlanCandidates({ planId, slot })
  const selectCandidate = useSelectCandidate()
  const savePlan = useSavePlan()
  const reloadPlan = useReloadPlan()

  const isBusy =
    selectCandidate.isPending ||
    savePlan.isPending ||
    reloadPlan.isPending ||
    isLeaving
  const actionError =
    selectCandidate.error ?? savePlan.error ?? reloadPlan.error ?? leaveError
  const canReload = isRevisionConflictError(actionError)

  const save = () => {
    if (!selectedId) return
    onActionStart()
    savePlan.reset()
    if (storedMeal?.candidateId === selectedId) {
      savePlan.mutate(
        { planId, revision: storedMeal.revision },
        { onSuccess: (saved) => onSaved(findSlotMealId(saved, slot)) },
      )
      return
    }
    selectCandidate.mutate(
      {
        planId,
        body: { revision, ...slot, candidateId: selectedId },
      },
      {
        onSuccess: ({ revision: selectedRevision }) => {
          onRevised(selectedRevision)
          setStoredMeal({ candidateId: selectedId, revision: selectedRevision })
          savePlan.mutate(
            { planId, revision: selectedRevision },
            { onSuccess: (saved) => onSaved(findSlotMealId(saved, slot)) },
          )
        },
      },
    )
  }

  const reload = () => {
    onActionStart()
    reloadPlan.mutate(planId, {
      onSuccess: ({ revision: currentRevision, status }) => {
        if (status === 'SAVED' || status === 'ACTIVE') {
          onSaved(null)
          return
        }
        if (status === 'ARCHIVED') {
          onChangeSettings()
          return
        }
        onRevised(currentRevision)
        setSelectedId(null)
        setStoredMeal(null)
        selectCandidate.reset()
        savePlan.reset()
        void candidatesQuery.refetch()
      },
    })
  }

  return (
    <>
      <ScreenHeader
        title={t('options-title')}
        subtitle={t('options-subtitle', {
          meal: t(MEAL_LABEL_KEYS[slot.mealType]),
        })}
      />
      <QueryContent
        query={candidatesQuery}
        failureMessage={t('options-failure')}
        retryLabel={t('options-retry')}
      >
        {(candidates) =>
          candidates.candidates.length === 0 ? (
            <>
              <Text variant="body">{t('options-empty')}</Text>
              {countExcluded(candidates, 'TOO_SLOW') > 0 ? (
                <Text variant="subtitle" color="textMuted">
                  {t('options-empty-slow')}
                </Text>
              ) : null}
              <Text variant="subtitle" color="textMuted">
                {t('options-empty-hint')}
              </Text>
            </>
          ) : (
            <>
              {candidates.candidates.map((candidate) => (
                <CandidateCard
                  key={candidate.candidateId}
                  candidate={candidate}
                  isSelected={selectedId === candidate.candidateId}
                  onPress={() => {
                    if (!isBusy) setSelectedId(candidate.candidateId)
                  }}
                />
              ))}
              <Text variant="subtitle" color="textMuted">
                {t('options-note')}
              </Text>
            </>
          )
        }
      </QueryContent>
      {actionError ? (
        <FormMessage message={getErrorMessage(actionError)} />
      ) : null}
      {canReload ? (
        <Button
          title={t('reload-options')}
          variant="secondary"
          isLoading={reloadPlan.isPending}
          onPress={reload}
        />
      ) : null}
      <Button
        title={t('save-plan')}
        isDisabled={!selectedId || canReload}
        isLoading={selectCandidate.isPending || savePlan.isPending}
        onPress={save}
      />
      <Button
        title={t('change-settings')}
        variant="secondary"
        isDisabled={isBusy && !isLeaving}
        isLoading={isLeaving}
        onPress={onChangeSettings}
      />
    </>
  )
}
