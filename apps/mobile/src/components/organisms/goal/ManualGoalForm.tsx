import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useEffectEvent } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { FormTextField } from '@/components/molecules/FormTextField'
import type { GoalDraft, GoalType } from '@/core/types'
import { parseDecimal } from '@/utils/numbers'

import { kcalFieldSchema, type KcalFieldValues } from './schemas'

type ManualGoalFormProps = {
  dailyKcal: string
  goalType: GoalType
  submitLabel: string
  isSaving: boolean
  onChange: (dailyKcal: string) => void
  onSubmit: (goal: GoalDraft) => void
}

export function ManualGoalForm({
  dailyKcal,
  goalType,
  submitLabel,
  isSaving,
  onChange,
  onSubmit,
}: ManualGoalFormProps) {
  const { t } = useTranslation('goal')
  const { control, handleSubmit, subscribe } = useForm<KcalFieldValues>({
    resolver: zodResolver(kcalFieldSchema),
    defaultValues: { dailyKcal },
  })
  const report = useEffectEvent(onChange)

  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ values }) => report(values.dailyKcal ?? ''),
      }),
    [subscribe],
  )

  const submit = handleSubmit(({ dailyKcal: text }) => {
    const kcal = parseDecimal(text)
    if (kcal !== null) onSubmit({ mode: 'MANUAL', goalType, dailyKcal: kcal })
  })

  return (
    <>
      <FormTextField
        control={control}
        name="dailyKcal"
        label={t('editor-kcal-label')}
        keyboardType="number-pad"
        placeholder={t('editor-kcal-placeholder')}
      />
      <Button
        title={submitLabel}
        isLoading={isSaving}
        onPress={() => void submit()}
      />
    </>
  )
}
