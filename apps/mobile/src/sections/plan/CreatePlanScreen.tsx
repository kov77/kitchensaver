import { useIsMutating } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useCallback, useEffect, useReducer } from 'react'
import { BackHandler } from 'react-native'
import { useTranslation } from 'react-i18next'

import { PLAN_WRITE_MUTATION_KEY } from '@/api/constants'
import { useCreatePlan } from '@/api/queries/useCreatePlan'
import { useDiscardDraftPlan } from '@/api/queries/useDiscardDraftPlan'
import type { CreatePlanBody } from '@/api/types'
import { KcalWarningDialog } from '@/components/organisms/goal/KcalWarningDialog'
import { AppScreen } from '@/components/templates/AppScreen'
import { showToast } from '@/core/toast/toastStore'
import { useAttemptKey } from '@/core/useAttemptKey'
import { getErrorMessage, isKcalWarningError } from '@/utils/errors'

import { PLAN_STEP } from './constants'
import { PeopleStep } from './PeopleStep'
import { PlanOptionsStep } from './PlanOptionsStep'
import { PrioritiesStep } from './PrioritiesStep'
import { WhenStep } from './WhenStep'
import {
  buildCreatePlanBody,
  confirmKcalWarning,
  createInitialFlowState,
  getFirstSlot,
  getSelectedPersonIds,
  planFlowReducer,
} from './utils'

export function CreatePlanScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const [{ step, draft, plan }, dispatch] = useReducer(
    planFlowReducer,
    undefined,
    () => createInitialFlowState(),
  )
  const {
    mutate: createPlan,
    error,
    isPending,
    variables: attempt,
    reset: resetAttempt,
  } = useCreatePlan()
  const { getAttemptKey, clearAttemptKey } = useAttemptKey()
  const discardDraft = useDiscardDraftPlan()
  const { mutate: discard, isPending: isArchiving } = discardDraft
  const isSavingPlan =
    useIsMutating({ mutationKey: PLAN_WRITE_MUTATION_KEY }) > 0
  const participantCount = getSelectedPersonIds(draft.participants).length

  const leave = useCallback(
    () => (router.canGoBack() ? router.back() : router.replace('/')),
    [router],
  )

  const send = (body: CreatePlanBody) => {
    const slot = getFirstSlot(body)
    createPlan(
      { body, idempotencyKey: getAttemptKey(JSON.stringify(body)) },
      {
        onSuccess: ({ id, revision }) => {
          clearAttemptKey()
          dispatch({ type: 'planCreated', plan: { id, revision, slot } })
        },
      },
    )
  }

  const finish = useCallback(() => {
    showToast({ message: t('saved') })
    leave()
  }, [t, leave])

  const openMeal = useCallback(
    (mealId: string | null) => {
      if (!plan || mealId === null) {
        finish()
        return
      }
      showToast({ message: t('saved') })
      router.replace({
        pathname: '/cook/[planId]/[mealId]',
        params: { planId: plan.id, mealId },
      })
    },
    [plan, finish, t, router],
  )

  const closeOptions = useCallback(() => {
    if (!plan) return
    discard(plan.id, {
      onSuccess: ({ status, isDiscarded }) => {
        if (status === 'SAVED' || status === 'ACTIVE') {
          finish()
          return
        }
        if (isDiscarded || status === 'ARCHIVED') {
          resetAttempt()
          dispatch({ type: 'optionsClosed' })
        }
      },
    })
  }, [plan, discard, resetAttempt, finish])

  const warnedPersonId = isKcalWarningError(error) ? error.personId : undefined

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (isPending || isArchiving || isSavingPlan) return true
        if (step === PLAN_STEP.OPTIONS) {
          closeOptions()
          return true
        }
        if (step === PLAN_STEP.PEOPLE) return false
        resetAttempt()
        dispatch({ type: 'back' })
        return true
      },
    )
    return () => subscription.remove()
  }, [step, isPending, isArchiving, isSavingPlan, resetAttempt, closeOptions])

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
          isGenerating={isPending}
          errorMessage={
            error && warnedPersonId === undefined
              ? getErrorMessage(error)
              : null
          }
          onGenerate={(modes) => send(buildCreatePlanBody({ ...draft, modes }))}
          onBack={(modes) => {
            if (isPending) return
            resetAttempt()
            dispatch({ type: 'prioritiesBack', modes })
          }}
        />
      ) : null}
      {step === PLAN_STEP.OPTIONS && plan ? (
        <PlanOptionsStep
          plan={plan}
          isLeaving={isArchiving}
          leaveError={discardDraft.error}
          onRevised={(revision) => dispatch({ type: 'planRevised', revision })}
          onSaved={openMeal}
          onActionStart={discardDraft.reset}
          onChangeSettings={closeOptions}
        />
      ) : null}
      {warnedPersonId !== undefined && attempt ? (
        <KcalWarningDialog
          onConfirm={() =>
            send(confirmKcalWarning(attempt.body, warnedPersonId))
          }
          onCancel={resetAttempt}
        />
      ) : null}
    </AppScreen>
  )
}
