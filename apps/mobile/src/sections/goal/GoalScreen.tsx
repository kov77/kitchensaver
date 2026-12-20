import { useLocalSearchParams } from 'expo-router'
import { type Dispatch, type SetStateAction, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { requestGoalEstimate } from '@/api/goalRequests'
import { useBodyParameters } from '@/api/queries/useBodyParameters'
import { usePerson } from '@/api/queries/usePerson'
import { useSaveGoal } from '@/api/queries/useSaveGoal'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { GoalEditor } from '@/components/organisms/GoalEditor'
import { KcalWarningDialog } from '@/components/organisms/goal/KcalWarningDialog'
import type { GoalEditorDraft } from '@/components/organisms/goal/types'
import {
  createGoalEditorDraft,
  stepBackGoalDraft,
} from '@/components/organisms/goal/utils'
import { AppScreen } from '@/components/templates/AppScreen'
import type { GoalDraft } from '@/core/types'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { getErrorMessage, isKcalWarningError } from '@/utils/errors'

export function GoalScreen() {
  const { t } = useTranslation('goal')
  const { personId } = useLocalSearchParams<{ personId: string }>()
  const {
    mutate: saveGoal,
    error,
    isPending,
    variables: attemptedGoal,
    reset: resetSave,
  } = useSaveGoal(personId)
  const parametersQuery = useBodyParameters(personId)
  const personQuery = usePerson({ personId })
  const [draft, setDraft] = useState<GoalEditorDraft | null>(null)
  const isLoadingParameters =
    parametersQuery.isPending && parametersQuery.fetchStatus === 'fetching'
  const isLoadingPerson =
    personQuery.isPending && personQuery.fetchStatus === 'fetching'
  const arePrefillUnavailable =
    parametersQuery.data === undefined && !isLoadingParameters

  if (draft === null && !isLoadingParameters && !isLoadingPerson) {
    setDraft(
      createGoalEditorDraft(
        parametersQuery.data ?? null,
        personQuery.data?.goal ?? null,
      ),
    )
  }

  const changeDraft: Dispatch<SetStateAction<GoalEditorDraft>> = (update) =>
    setDraft((current) => {
      if (current === null) return current
      return typeof update === 'function' ? update(current) : update
    })

  const { goBack, leave } = useLeaveScreen(
    { pathname: '/person/[personId]', params: { personId } },
    {
      isBlocked: isPending,
      stepBack: () => {
        const previous = draft ? stepBackGoalDraft(draft) : null
        if (!previous) return false
        setDraft(previous)
        return true
      },
    },
  )

  const save = (goal: GoalDraft) => saveGoal(goal, { onSuccess: leave })
  const isKcalConfirmationNeeded = isKcalWarningError(error)

  return (
    <AppScreen>
      <BackHeader label={t('back')} isDisabled={isPending} onBack={goBack} />
      <ScreenHeader title={t('screen-title')} subtitle={t('screen-subtitle')} />
      {arePrefillUnavailable ? (
        <Text variant="body" color="textMuted">
          {t('screen-parameters-unavailable')}
        </Text>
      ) : null}
      {draft ? (
        <GoalEditor
          draft={draft}
          submitLabel={t('screen-save')}
          isSaving={isPending}
          saveErrorMessage={
            error && !isKcalConfirmationNeeded ? getErrorMessage(error) : null
          }
          onDraftChange={changeDraft}
          onEstimate={(input) => requestGoalEstimate(personId, input)}
          onSave={save}
        />
      ) : (
        <Spinner />
      )}
      {isKcalConfirmationNeeded && attemptedGoal ? (
        <KcalWarningDialog
          onConfirm={() => save({ ...attemptedGoal, confirmKcalWarning: true })}
          onCancel={resetSave}
        />
      ) : null}
      <Button title={t('screen-cancel')} variant="secondary" onPress={leave} />
    </AppScreen>
  )
}
