import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { FormCheckbox } from '@/components/molecules/FormCheckbox'
import { FormChoiceField } from '@/components/molecules/FormChoiceField'
import { FormDateField } from '@/components/molecules/FormDateField'
import { FormStepperField } from '@/components/molecules/FormStepperField'
import { addYears } from '@/utils/dates'
import { toOptions } from '@/utils/options'

import {
  DAYS_LABEL_KEYS,
  MAX_EXTRA_PORTIONS,
  PLAN_DAYS,
  PLAN_STEP,
  START_DATE_YEARS_AHEAD,
} from './constants'
import { MealTypesField } from './MealTypesField'
import { StepHeader } from './StepHeader'
import { createWhenSchema, type WhenValues } from './schemas'
import type { WhenDraft } from './types'
import { toWhenDraft } from './utils'

type WhenStepProps = {
  participantCount: number
  initialWhen: WhenDraft
  onNext: (when: WhenDraft) => void
  onBack: (when: WhenDraft) => void
}

export function WhenStep({
  participantCount,
  initialWhen,
  onNext,
  onBack,
}: WhenStepProps) {
  const { t } = useTranslation('plan')
  const { control, handleSubmit, getValues } = useForm<WhenValues>({
    resolver: zodResolver(createWhenSchema(participantCount)),
    defaultValues: initialWhen,
  })
  const hasExtraPortions = useWatch({ control, name: 'hasExtraPortions' })
  const today = new Date()

  const submit = handleSubmit((values) => {
    const when = toWhenDraft(values)
    if (when) onNext(when)
  })

  const goBack = () => {
    const when = toWhenDraft(getValues())
    if (when) onBack(when)
  }

  return (
    <>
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
      <FormCheckbox
        control={control}
        name="hasExtraPortions"
        label={t('extra-toggle')}
      />
      {hasExtraPortions ? (
        <>
          <FormStepperField
            control={control}
            name="extraPortions"
            label={t('extra-label')}
            min={1}
            max={MAX_EXTRA_PORTIONS}
            decreaseLabel={t('extra-decrease')}
            increaseLabel={t('extra-increase')}
          />
          <Text variant="subtitle" color="textMuted">
            {t('extra-hint')}
          </Text>
        </>
      ) : null}
      <Button title={t('next')} onPress={() => void submit()} />
      <Button title={t('back')} variant="secondary" onPress={goBack} />
    </>
  )
}
