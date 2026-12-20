import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { FormChoiceField } from '@/components/molecules/FormChoiceField'
import { FormDateField } from '@/components/molecules/FormDateField'
import { FormMessage } from '@/components/molecules/FormMessage'
import { addYears } from '@/utils/dates'
import { toOptions } from '@/utils/options'
import { useHardwareBack } from '@/utils/useHardwareBack'

import {
  COOKING_TIME_LABEL_KEYS,
  COOKING_TIMES,
  DAYS_LABEL_KEYS,
  PLAN_DAYS,
  PLAN_STEP,
  START_DATE_YEARS_AHEAD,
} from './constants'
import { MealTypesField } from './MealTypesField'
import { StepHeader } from './StepHeader'
import { whenSchema, type WhenValues } from './schemas'
import type { WhenDraft } from './types'
import { toWhenDraft } from './utils'

type WhenStepProps = {
  initialWhen: WhenDraft
  isGenerating: boolean
  errorMessage: string | null
  onGenerate: (when: WhenDraft) => void
  onBack: (when: WhenDraft) => void
}

export function WhenStep({
  initialWhen,
  isGenerating,
  errorMessage,
  onGenerate,
  onBack,
}: WhenStepProps) {
  const { t } = useTranslation('plan')
  const { control, handleSubmit, getValues } = useForm<WhenValues>({
    resolver: zodResolver(whenSchema),
    defaultValues: initialWhen,
  })
  const today = new Date()

  const generate = handleSubmit((values) => {
    const when = toWhenDraft(values)
    if (when) onGenerate(when)
  })

  const goBack = () => {
    if (isGenerating) return
    onBack(toWhenDraft(getValues()) ?? initialWhen)
  }

  useHardwareBack(() => {
    goBack()
    return true
  })

  return (
    <>
      <BackHeader label={t('back')} isDisabled={isGenerating} onBack={goBack} />
      <StepHeader
        step={PLAN_STEP.WHEN}
        title={t('when-title')}
        subtitle={t('when-subtitle')}
      />
      <FormDateField
        control={control}
        name="startDate"
        label={t('start-date-label')}
        placeholder={t('start-date-placeholder')}
        minimumDate={today}
        maximumDate={addYears(today, START_DATE_YEARS_AHEAD)}
      />
      <FormChoiceField
        control={control}
        name="days"
        label={t('days-label')}
        options={toOptions(PLAN_DAYS, (days) => t(DAYS_LABEL_KEYS[days]))}
      />
      <MealTypesField control={control} name="mealTypes" />
      <FormChoiceField
        control={control}
        name="cookingTime"
        label={t('cooking-time-label')}
        options={toOptions(COOKING_TIMES, (time) =>
          t(COOKING_TIME_LABEL_KEYS[time]),
        )}
      />
      <Text variant="subtitle" color="textMuted">
        {t('cooking-time-hint')}
      </Text>
      {errorMessage ? <FormMessage message={errorMessage} /> : null}
      <Button
        title={t('generate-options')}
        isLoading={isGenerating}
        onPress={() => void generate()}
      />
    </>
  )
}
