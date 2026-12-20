import { type Dispatch, type SetStateAction, useReducer, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCreateOnboarding } from '@/api/queries/useCreateOnboarding'
import type { OnboardingBody } from '@/api/types'
import type { AllergyAnswerValues } from '@/components/organisms/allergy/schemas'
import type { GoalEditorDraft } from '@/components/organisms/goal/types'
import { KcalWarningDialog } from '@/components/organisms/goal/KcalWarningDialog'
import { EMPTY_PROFILE } from '@/components/organisms/profile/constants'
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog'
import { AppScreen } from '@/components/templates/AppScreen'
import { useAttemptKey } from '@/core/useAttemptKey'
import { getErrorMessage, isKcalWarningError } from '@/utils/errors'
import { useHardwareBack } from '@/utils/useHardwareBack'
import { useOpen } from '@/utils/useOpen'

import { AllergyStep } from './AllergyStep'
import { INITIAL_FLOW_STATE } from './constants'
import { GoalStep } from './GoalStep'
import { ProfileStep } from './ProfileStep'
import { buildOnboardingBody, onboardingFlowReducer } from './utils'

type PersonSetupFlowProps = {
  title: string
  exitLabel: string
  onExit: () => void
  onBackFromStart?: () => void
  onCreated?: () => void
}

export function PersonSetupFlow({
  title,
  exitLabel,
  onExit,
  onBackFromStart,
  onCreated,
}: PersonSetupFlowProps) {
  const {
    mutate: createOnboarding,
    error,
    isPending,
    variables: attempt,
    reset: resetAttempt,
  } = useCreateOnboarding()
  const { getAttemptKey } = useAttemptKey()
  const { t } = useTranslation('onboarding')
  const [flow, dispatch] = useReducer(onboardingFlowReducer, INITIAL_FLOW_STATE)
  const [hasProfileInput, setHasProfileInput] = useState(false)
  const [isLeaving, { open: askToLeave, close: closeLeaveDialog }] = useOpen()
  const hasUnsavedInput = hasProfileInput || flow.profile !== null

  const requestExit = (exit: () => void) => {
    if (hasUnsavedInput) {
      askToLeave()
      return
    }
    exit()
  }

  const send = (body: OnboardingBody) =>
    createOnboarding(
      { body, idempotencyKey: getAttemptKey(JSON.stringify(body)) },
      { onSuccess: onCreated },
    )

  const submit = (allergies: AllergyAnswerValues) => {
    if (flow.step !== 'allergies') return
    send(buildOnboardingBody(flow.profile, flow.goal, allergies))
  }

  const confirmKcalWarning = () => {
    const goal = attempt?.body.goal
    if (!attempt || !goal) return
    send({ ...attempt.body, goal: { ...goal, confirmKcalWarning: true } })
  }

  const isKcalConfirmationNeeded = isKcalWarningError(error)

  const changeGoalDraft: Dispatch<SetStateAction<GoalEditorDraft>> = (update) =>
    dispatch({ type: 'goalDraftChanged', update })

  const goBack = () => {
    if (isPending) return
    resetAttempt()
    dispatch({ type: 'back' })
  }

  useHardwareBack(() => {
    if (flow.step !== 'profile') {
      goBack()
      return true
    }
    if (!onBackFromStart) return false
    requestExit(onBackFromStart)
    return true
  })

  return (
    <AppScreen>
      {flow.step === 'profile' ? (
        <ProfileStep
          title={title}
          initialValues={flow.profile ?? EMPTY_PROFILE}
          exitLabel={exitLabel}
          onNext={(profile) => dispatch({ type: 'profileSubmitted', profile })}
          onDirtyChange={setHasProfileInput}
          onExit={() => requestExit(onExit)}
        />
      ) : null}
      {flow.step === 'goal' ? (
        <GoalStep
          dateOfBirth={flow.profile.dateOfBirth}
          draft={flow.goalDraft}
          onDraftChange={changeGoalDraft}
          onNext={(goal) => dispatch({ type: 'goalChosen', goal })}
          onBack={goBack}
        />
      ) : null}
      {flow.step === 'allergies' ? (
        <AllergyStep
          initialValues={flow.allergies}
          errorMessage={
            error && !isKcalConfirmationNeeded ? getErrorMessage(error) : null
          }
          isSubmitting={isPending}
          onChange={(allergies) =>
            dispatch({ type: 'allergiesChanged', allergies })
          }
          onBack={goBack}
          onSubmit={submit}
        />
      ) : null}
      {isLeaving ? (
        <ConfirmDialog
          title={t('leave-title')}
          message={t('leave-message')}
          confirmLabel={t('leave-confirm')}
          cancelLabel={t('leave-cancel')}
          confirmVariant="danger"
          onConfirm={() => {
            closeLeaveDialog()
            onExit()
          }}
          onCancel={closeLeaveDialog}
        />
      ) : null}
      {isKcalConfirmationNeeded ? (
        <KcalWarningDialog
          onConfirm={confirmKcalWarning}
          onCancel={resetAttempt}
        />
      ) : null}
    </AppScreen>
  )
}
