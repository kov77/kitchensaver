import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useEffectEvent } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { FormMessage } from '@/components/molecules/FormMessage'
import type { BodyParameters } from '@/core/types'

import { BodyParametersFields } from '../body/BodyParametersFields'
import {
  bodyParametersSchema,
  type BodyParametersValues,
} from '../body/schemas'
import { toBodyParameters } from '../body/utils'

type EstimateInputsFormProps = {
  values: BodyParametersValues
  errorMessage: string | null
  isEstimating: boolean
  onChange: (values: BodyParametersValues) => void
  onSubmit: (parameters: BodyParameters) => void
}

export function EstimateInputsForm({
  values,
  errorMessage,
  isEstimating,
  onChange,
  onSubmit,
}: EstimateInputsFormProps) {
  const { t } = useTranslation('goal')
  const form = useForm<BodyParametersValues>({
    resolver: zodResolver(bodyParametersSchema),
    defaultValues: values,
  })
  const { subscribe } = form
  const report = useEffectEvent(onChange)

  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ values: changed }) => report(changed),
      }),
    [subscribe],
  )

  const submit = form.handleSubmit((submitted) => {
    const parameters = toBodyParameters(submitted)
    if (parameters) onSubmit(parameters)
  })

  return (
    <FormProvider {...form}>
      <Text variant="body" color="textMuted">
        {t('editor-body-intro')}
      </Text>
      <BodyParametersFields />
      {errorMessage ? <FormMessage message={errorMessage} /> : null}
      <Button
        title={t('editor-calculate')}
        isLoading={isEstimating}
        onPress={() => void submit()}
      />
    </FormProvider>
  )
}
