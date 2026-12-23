import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { FormChoiceField } from '@/components/molecules/FormChoiceField'
import { FormDateField } from '@/components/molecules/FormDateField'
import { FormMessage } from '@/components/molecules/FormMessage'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { SectionCard } from '@/components/molecules/SectionCard'
import { addYears } from '@/utils/dates'
import { toOptions } from '@/utils/options'
import { useHardwareBack } from '@/utils/useHardwareBack'

import {
  COOKING_TIME_LABEL_KEYS,
  COOKING_TIMES,
  DAYS_LABEL_KEYS,
  PLAN_DAYS,
  START_DATE_YEARS_AHEAD,
} from './constants'
import { MealTypesField } from './MealTypesField'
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
      <ScreenHeader
        title={t('when-title')}
        info={t('when-info')}
        back={{ label: t('back'), onPress: goBack, isDisabled: isGenerating }}
      />
      <SectionCard title={t('start-date-label')}>
        <FormDateField
          control={control}
          name="startDate"
          accessibilityLabel={t('start-date-label')}
          placeholder={t('start-date-placeholder')}
          minimumDate={today}
          maximumDate={addYears(today, START_DATE_YEARS_AHEAD)}
        />
      </SectionCard>
      <SectionCard title={t('days-label')}>
        <FormChoiceField
          control={control}
          name="days"
          options={toOptions(PLAN_DAYS, (days) => t(DAYS_LABEL_KEYS[days]))}
        />
      </SectionCard>
      <SectionCard title={t('meals-label')}>
        <MealTypesField control={control} name="mealTypes" />
      </SectionCard>
      <SectionCard title={t('cooking-time-label')}>
        <FormChoiceField
          control={control}
          name="cookingTime"
          hint={t('cooking-time-hint')}
          options={toOptions(COOKING_TIMES, (time) =>
            t(COOKING_TIME_LABEL_KEYS[time]),
          )}
        />
      </SectionCard>
      {errorMessage ? <FormMessage message={errorMessage} /> : null}
      <Button
        title={t('generate-options')}
        isLoading={isGenerating}
        onPress={() => void generate()}
      />
    </>
  )
}
