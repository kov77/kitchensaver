import { useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useReducer, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCreatePlan } from '@/api/queries/useCreatePlan'
import { useDeletePlan } from '@/api/queries/useDeletePlan'
import { planMenusQuery } from '@/api/queries/usePlanMenus'
import type { CreatePlanBody, PlanDetail } from '@/api/types'
import { KcalWarningDialog } from '@/components/organisms/goal/KcalWarningDialog'
import { AppScreen } from '@/components/templates/AppScreen'
import { SCENARIO } from '@/core/constants'
import { startScenario } from '@/core/scenarioTimings'
import { showToast } from '@/core/toast/toastStore'
import { useAttemptKey } from '@/core/useAttemptKey'
import { useLeave } from '@/core/useLeave'
import {
  getErrorMessage,
  isKcalWarningError,
  isRateLimitedError,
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
  const { mutate: deletePlan } = useDeletePlan()
  const queryClient = useQueryClient()
  const [isLoadingMenus, setIsLoadingMenus] = useState(false)
  const previousPlan = result && {
    id: result.plan.id,
    revision: result.choice.stored?.revision ?? result.plan.revision,
  }

  const leave = useLeave('/')

  const deletePrevious = ({
    id: planId,
    revision,
  }: Pick<DraftPlan, 'id' | 'revision'>) =>
    deletePlan(
      { planId, revision },
      { onError: () => showToast({ message: t('previous-draft-kept') }) },
    )

  const showOptions = ({ id, revision, participants }: PlanDetail) => {
    dispatch({
      type: 'planCreated',
      plan: {
        id,
        revision,
        participants: participants.map(
          ({ personId, name, effectiveTargets }) => ({
            personId,
            name,
            effectiveTargets,
          }),
        ),
      },
    })
    if (previousPlan && previousPlan.id !== id) {
      deletePrevious(previousPlan)
    }
  }

  const dropLimitedPlan = (
    { id: planId, revision }: PlanDetail,
    limitError: unknown,
  ) => {
    deletePlan(
      { planId, revision },
      { onError: () => showToast({ message: t('new-draft-kept') }) },
    )
    const reason = getErrorMessage(limitError)
    dispatch({ type: 'limitReached' })
    showToast({
      message: result ? t('options-limited-kept', { reason }) : reason,
      variant: 'error',
    })
  }

  const send = (body: CreatePlanBody) => {
    createPlan(
      { body, idempotencyKey: getAttemptKey(JSON.stringify(body)) },
      {
        onSuccess: (plan) => {
          clearAttemptKey()
          setIsLoadingMenus(true)
          queryClient
            .fetchQuery(planMenusQuery(plan.id))
            .then(
              () => showOptions(plan),
              (menusError: unknown) => {
                if (isRateLimitedError(menusError)) {
                  dropLimitedPlan(plan, menusError)
                  return
                }
                showOptions(plan)
              },
            )
            .finally(() => setIsLoadingMenus(false))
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
          isGenerating={isPending || isLoadingMenus}
          errorMessage={
            error && warnedPersonId === undefined
              ? getErrorMessage(error)
              : null
          }
          onGenerate={(when) => {
            startScenario(SCENARIO.MENU_GENERATE)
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
