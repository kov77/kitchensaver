import { useTranslation } from 'react-i18next'

import { useDeletePlan } from '@/api/queries/useDeletePlan'
import type { PlanSummary } from '@/api/types'
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog'
import { FormMessage } from '@/components/molecules/FormMessage'
import { showToast } from '@/core/toast/toastStore'
import { formatPlanPeriod } from '@/utils/dates'
import { getErrorMessage, isRevisionConflictError } from '@/utils/errors'
import { useOpen } from '@/utils/useOpen'

import { PlanCard } from './PlanCard'

type PlanRowProps = {
  plan: PlanSummary
  onOpen: () => void
}

export function PlanRow({ plan, onOpen }: PlanRowProps) {
  const { t } = useTranslation('plan')
  const [isAsking, { open: ask, close: cancel }] = useOpen()
  const { mutateAsync: deletePlan, isPending, error } = useDeletePlan()
  const { id: planId, status, revision, periodStart, days } = plan
  const isDraft = status === 'DRAFT'
  const period = formatPlanPeriod(periodStart, days)

  const confirm = () => {
    if (isPending) return
    void deletePlan({ planId, revision }).then(() => {
      cancel()
      showToast({
        message: isDraft ? t('draft-deleted') : t('plan-deleted'),
      })
    }, cancel)
  }

  return (
    <>
      <PlanCard
        plan={plan}
        isBusy={isPending}
        onPress={onOpen}
        onDelete={ask}
      />
      {error ? (
        <FormMessage
          message={
            isRevisionConflictError(error)
              ? t('delete-plan-changed')
              : getErrorMessage(error)
          }
        />
      ) : null}
      {isAsking ? (
        <ConfirmDialog
          title={isDraft ? t('delete-draft-title') : t('delete-plan-title')}
          message={t('delete-plan-message', { period })}
          confirmLabel={t('delete-confirm')}
          cancelLabel={t('delete-cancel')}
          confirmVariant="danger"
          isConfirming={isPending}
          onConfirm={confirm}
          onCancel={cancel}
        />
      ) : null}
    </>
  )
}
