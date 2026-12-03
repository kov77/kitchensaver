import { useRouter } from 'expo-router'
import { useEffect, useReducer } from 'react'
import { BackHandler } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useCreatePlan } from '@/api/queries/useCreatePlan'
import type { CreatePlanBody } from '@/api/types'
import { KcalWarningDialog } from '@/components/organisms/goal/KcalWarningDialog'
import { AppScreen } from '@/components/templates/AppScreen'
import { showToast } from '@/core/toast/toastStore'
import { getErrorMessage, isKcalWarningError } from '@/utils/errors'

import { PLAN_STEP } from './constants'
import { PeopleStep } from './PeopleStep'
import { PrioritiesStep } from './PrioritiesStep'
import { WhenStep } from './WhenStep'
import {
  buildCreatePlanBody,
  confirmKcalWarning,
  createInitialFlowState,
  getSelectedPersonIds,
  planFlowReducer,
} from './utils'

export function CreatePlanScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const [{ step, draft }, dispatch] = useReducer(
    planFlowReducer,
    undefined,
    () => createInitialFlowState(),
  )
  const {
    mutate: createPlan,
    error,
    isPending,
    variables: attemptedBody,
    reset: resetAttempt,
  } = useCreatePlan()
  const participantCount = getSelectedPersonIds(draft.participants).length

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))

  const send = (body: CreatePlanBody) =>
    createPlan(body, {
      onSuccess: () => {
        showToast({ message: t('saved') })
        leave()
      },
    })

  const warnedPersonId = isKcalWarningError(error) ? error.personId : undefined

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (isPending) return true
        if (step === PLAN_STEP.PEOPLE) return false
        resetAttempt()
        dispatch({ type: 'back' })
        return true
      },
    )
    return () => subscription.remove()
  }, [step, isPending, resetAttempt])

  return (
    <AppScreen>
      {step === PLAN_STEP.PEOPLE ? (
        <PeopleStep
          initialParticipants={draft.participants}
          onNext={(participants) =>
            dispatch({ type: 'peopleSubmitted', participants })
          }
          onExit={leave}
        />
      ) : null}
      {step === PLAN_STEP.WHEN ? (
        <WhenStep
          participantCount={participantCount}
          initialWhen={draft.when}
          onNext={(when) => dispatch({ type: 'whenSubmitted', when })}
          onBack={(when) => dispatch({ type: 'whenBack', when })}
        />
      ) : null}
      {step === PLAN_STEP.PRIORITIES ? (
        <PrioritiesStep
          participantCount={participantCount}
          initialModes={draft.modes}
          isSaving={isPending}
          errorMessage={
            error && warnedPersonId === undefined
              ? getErrorMessage(error)
              : null
          }
          onSave={(modes) => send(buildCreatePlanBody({ ...draft, modes }))}
          onBack={(modes) => {
            if (isPending) return
            resetAttempt()
            dispatch({ type: 'prioritiesBack', modes })
          }}
        />
      ) : null}
      {warnedPersonId !== undefined && attemptedBody ? (
        <KcalWarningDialog
          onConfirm={() =>
            send(confirmKcalWarning(attemptedBody, warnedPersonId))
          }
          onCancel={resetAttempt}
        />
      ) : null}
    </AppScreen>
  )
}
