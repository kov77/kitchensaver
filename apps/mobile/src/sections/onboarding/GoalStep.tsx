import type { Dispatch, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'

import { requestGoalPreview } from '@/api/goalRequests'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { GoalEditor } from '@/components/organisms/GoalEditor'
import type { GoalEditorDraft } from '@/components/organisms/goal/types'
import type { EstimateInput, GoalDraft } from '@/core/types'
import { toIsoDate } from '@/utils/dates'

type GoalStepProps = {
  dateOfBirth: Date
  draft: GoalEditorDraft
  onDraftChange: Dispatch<SetStateAction<GoalEditorDraft>>
  onNext: (goal: GoalDraft | null) => void
  onBack: () => void
}

export function GoalStep({
  dateOfBirth,
  draft,
  onDraftChange,
  onNext,
  onBack,
}: GoalStepProps) {
  const { t } = useTranslation('onboarding')
  const estimate = (input: EstimateInput) =>
    requestGoalPreview(toIsoDate(dateOfBirth), input)

  return (
    <>
      <BackHeader label={t('back')} onBack={onBack} />
      <ScreenHeader title={t('goal-title')} subtitle={t('goal-subtitle')} />
      <GoalEditor
        draft={draft}
        submitLabel={t('next')}
        isSaving={false}
        saveErrorMessage={null}
        onDraftChange={onDraftChange}
        onEstimate={estimate}
        onSave={onNext}
      />
      <Text variant="subtitle" color="textMuted">
        {t('skip-hint')}
      </Text>
      <Button
        title={t('skip')}
        variant="secondary"
        onPress={() => onNext(null)}
      />
    </>
  )
}
