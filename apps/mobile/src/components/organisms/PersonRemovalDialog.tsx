import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog'
import { formatPlanPeriod } from '@/utils/dates'

type RemovalPlan = {
  planId: string
  periodStart: string
  days: number
  outcome: 'KEEPS_MEALS' | 'ARCHIVES_PLAN'
}

type PersonRemovalDialogProps = {
  name: string
  isLastProfile: boolean
  plans: readonly RemovalPlan[]
  isRemoving: boolean
  onConfirm: () => void
  onCancel: () => void
}

const OUTCOME_KEYS = {
  KEEPS_MEALS: 'delete-plan-keeps',
  ARCHIVES_PLAN: 'delete-plan-archives',
} as const

export function PersonRemovalDialog({
  name,
  isLastProfile,
  plans,
  isRemoving,
  onConfirm,
  onCancel,
}: PersonRemovalDialogProps) {
  const { t } = useTranslation('person')

  return (
    <ConfirmDialog
      title={t('delete-title', { name })}
      message={t('delete-message')}
      confirmLabel={t('delete-confirm')}
      cancelLabel={t('cancel')}
      confirmVariant="danger"
      isConfirming={isRemoving}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {plans.map(({ planId, periodStart, days, outcome }) => (
        <Text key={planId} variant="subtitle" color="danger">
          {t(OUTCOME_KEYS[outcome], {
            name,
            period: formatPlanPeriod(periodStart, days),
          })}
        </Text>
      ))}
      {isLastProfile ? (
        <Text variant="subtitle" color="warning">
          {t('delete-last-profile')}
        </Text>
      ) : null}
    </ConfirmDialog>
  )
}
