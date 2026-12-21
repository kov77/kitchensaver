import { useRouter } from 'expo-router'
import { useReducer } from 'react'
import { useTranslation } from 'react-i18next'

import { useCreatePlan } from '@/api/queries/useCreatePlan'
import { useDiscardDraftPlan } from '@/api/queries/useDiscardDraftPlan'
import type { CreatePlanBody } from '@/api/types'
import { KcalWarningDialog } from '@/components/organisms/goal/KcalWarningDialog'
import { AppScreen } from '@/components/templates/AppScreen'
import { showToast } from '@/core/toast/toastStore'
import { useAttemptKey } from '@/core/useAttemptKey'
import { useLeave } from '@/core/useLeave'
import {
  getErrorMessage,
  isKcalWarningError,
  isPlanNotDraftError,
} from '@/utils/errors'

import { PLAN_STEP } from './constants'
import { PeopleStep } from './PeopleStep'
import { PlanMenuStep } from './PlanMenuStep'
import type { DraftPlan } from './types'
import { WhenStep } from './WhenStep'
import {
  buildCreatePlanBody,
  confirmKcalWarning,
  createInitialFlowState,
  planFlowReducer,
} from './utils'

export function CreatePlanScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const [{ step, draft, result }, dispatch] = useReducer(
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
  const { mutate: discard } = useDiscardDraftPlan()
  const previousPlan = result && {
    id: result.plan.id,
    revision: result.choice.stored?.revision ?? result.plan.revision,
  }

  const leave = useLeave('/')

  const discardPrevious = ({ id: planId, revision }: DraftPlan) =>
    discard(
      { planId, revision },
      {
        onError: (discardError) => {
          if (isPlanNotDraftError(discardError)) return
          showToast({ message: t('previous-draft-kept') })
        },
      },
    )

  const send = (body: CreatePlanBody) => {
    createPlan(
      { body, idempotencyKey: getAttemptKey(JSON.stringify(body)) },
      {
        onSuccess: ({ id, revision }) => {
          clearAttemptKey()
          dispatch({ type: 'planCreated', plan: { id, revision } })
          if (previousPlan && previousPlan.id !== id) {
            discardPrevious(previousPlan)
          }
        },
      },
    )
  }

  const openPlan = (planId: string) => {
    showToast({ message: t('saved') })
    router.replace({ pathname: '/plan/[planId]', params: { planId } })
  }

  const warnedPersonId = isKcalWarningError(error) ? error.personId : undefined

  return (
    <AppScreen>
      {step === PLAN_STEP.PEOPLE ? (
        <PeopleStep
          initialPeople={draft.people}
          exitLabel={result ? t('back-to-menu') : t('back')}
          onNext={(people) => dispatch({ type: 'peopleSubmitted', people })}
          onExit={() =>
            result ? dispatch({ type: 'settingsClosed' }) : leave()
          }
        />
      ) : null}
      {step === PLAN_STEP.WHEN ? (
        <WhenStep
          initialWhen={draft.when}
          isGenerating={isPending}
          errorMessage={
            error && warnedPersonId === undefined
              ? getErrorMessage(error)
              : null
          }
          onGenerate={(when) => {
            dispatch({ type: 'generateRequested', when })
            send(buildCreatePlanBody({ ...draft, when }))
          }}
          onBack={(when) => {
            resetAttempt()
            dispatch({ type: 'whenBack', when })
          }}
        />
      ) : null}
      {step === PLAN_STEP.OPTIONS && result ? (
        <PlanMenuStep
          key={result.plan.id}
          plan={result.plan}
          choice={result.choice}
          onChoiceChange={(choice) => dispatch({ type: 'menuChosen', choice })}
          onSaved={() => openPlan(result.plan.id)}
          onChangeSettings={() => dispatch({ type: 'settingsOpened' })}
          onPlanGone={() => dispatch({ type: 'planGone' })}
          onClose={() => {
            showToast({ message: t('draft-kept') })
            leave()
          }}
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
