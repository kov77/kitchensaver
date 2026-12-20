import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useEffectEvent, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { FormDatePartsField } from '@/components/molecules/FormDatePartsField'
import { FormMessage } from '@/components/molecules/FormMessage'
import { FormTextField } from '@/components/molecules/FormTextField'
import { MAX_PROFILE_AGE, MIN_PROFILE_AGE } from '@/core/constants'
import {
  fromDateParts,
  getDatePartOrder,
  subtractYears,
  toDateParts,
} from '@/utils/dates'

import { createProfileSchema, type ProfileValues } from './profile/schemas'
import type { ProfileDraft } from './profile/types'

type ProfileFormProps = {
  initialValues: ProfileDraft
  submitLabel: string
  isSubmitting?: boolean
  errorMessage?: string | null
  onDirtyChange?: (isDirty: boolean) => void
  onSubmit: (values: { name: string; dateOfBirth: Date }) => void
}

export function ProfileForm({
  initialValues,
  submitLabel,
  isSubmitting = false,
  errorMessage = null,
  onDirtyChange,
  onSubmit,
}: ProfileFormProps) {
  const { t, i18n } = useTranslation('profile')
  const bounds = useMemo(() => {
    const today = new Date()
    return {
      minimumDate: subtractYears(today, MAX_PROFILE_AGE),
      maximumDate: subtractYears(today, MIN_PROFILE_AGE),
    }
  }, [])
  const { control, handleSubmit, subscribe } = useForm<ProfileValues>({
    resolver: zodResolver(createProfileSchema(bounds)),
    defaultValues: {
      name: initialValues.name,
      dateOfBirth: toDateParts(initialValues.dateOfBirth),
    },
  })

  const reportDirty = useEffectEvent((isDirty: boolean) =>
    onDirtyChange?.(isDirty),
  )

  useEffect(
    () =>
      subscribe({
        formState: { isDirty: true },
        callback: ({ isDirty }) => reportDirty(isDirty ?? false),
      }),
    [subscribe],
  )

  const submit = handleSubmit(({ name, dateOfBirth: parts }) => {
    const dateOfBirth = fromDateParts(parts)
    if (dateOfBirth) onSubmit({ name, dateOfBirth })
  })

  return (
    <>
      <FormTextField
        control={control}
        name="name"
        label={t('name-label')}
        autoCapitalize="words"
        autoComplete="given-name"
        placeholder={t('name-placeholder')}
      />
      <FormDatePartsField
        control={control}
        name="dateOfBirth"
        label={t('date-of-birth-label')}
        partLabels={{
          day: t('date-part-day'),
          month: t('date-part-month'),
          year: t('date-part-year'),
        }}
        order={getDatePartOrder(i18n.language)}
      />
      {errorMessage ? <FormMessage message={errorMessage} /> : null}
      <Button
        title={submitLabel}
        isLoading={isSubmitting}
        onPress={() => void submit()}
      />
    </>
  )
}
