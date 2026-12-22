import { useTranslation } from 'react-i18next'

import { useArchivePlan } from '@/api/queries/useArchivePlan'
import { useDiscardDraftPlan } from '@/api/queries/useDiscardDraftPlan'
import type { PlanSummary } from '@/api/types'
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog'
import { FormMessage } from '@/components/molecules/FormMessage'
import { showToast } from '@/core/toast/toastStore'
import { formatPlanPeriod } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { useOpen } from '@/utils/useOpen'

import { PlanCard } from './PlanCard'

type PlanRowProps = {
  plan: PlanSummary
  onOpen: () => void
}

export function PlanRow({ plan, onOpen }: PlanRowProps) {
  const { t } = useTranslation('plan')
  const [isAsking, { open: ask, close: cancel }] = useOpen()
  const discard = useDiscardDraftPlan()
  const archive = useArchivePlan()
  const { id: planId, status, revision, periodStart, days } = plan
  const isDraft = status === 'DRAFT'
  const { isPending, error } = isDraft ? discard : archive
  const period = formatPlanPeriod(periodStart, days)

  const confirm = () => {
    if (isPending) return
    const removal = isDraft
      ? discard.mutateAsync({ planId, revision })
      : archive.mutateAsync(planId)
    void removal.then(() => {
      cancel()
      showToast({
        message: isDraft ? t('draft-discarded') : t('plan-archived'),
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
      {error ? <FormMessage message={getErrorMessage(error)} /> : null}
      {isAsking ? (
        <ConfirmDialog
          title={isDraft ? t('discard-title') : t('archive-title')}
          message={
            isDraft
              ? t('discard-message', { period })
              : t('archive-message', { period })
          }
          confirmLabel={isDraft ? t('discard-confirm') : t('archive-confirm')}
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
