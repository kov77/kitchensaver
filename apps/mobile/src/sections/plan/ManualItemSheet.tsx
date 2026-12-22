import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { FormMessage } from '@/components/molecules/FormMessage'
import { FormTextField } from '@/components/molecules/FormTextField'

import { manualItemSchema, type ManualItemValues } from './schemas'

type ManualItemSheetProps = {
  title: string
  initialValues: ManualItemValues
  isSaving: boolean
  errorMessage: string | null
  onSubmit: (values: { name: string; quantity: string | null }) => void
  onClose: () => void
}

export function ManualItemSheet({
  title,
  initialValues,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: ManualItemSheetProps) {
  const { t } = useTranslation('plan')
  const { control, handleSubmit } = useForm<ManualItemValues>({
    resolver: zodResolver(manualItemSchema),
    defaultValues: initialValues,
  })

  const submit = handleSubmit(({ name, quantity }) =>
    onSubmit({ name, quantity: quantity === '' ? null : quantity }),
  )

  return (
    <BottomSheet
      title={title}
      closeLabel={t('swap-close')}
      isBusy={isSaving}
      onClose={onClose}
      footer={
        <>
          {errorMessage ? <FormMessage message={errorMessage} /> : null}
          <Button
            title={t('shopping-own-save')}
            isLoading={isSaving}
            onPress={() => void submit()}
          />
        </>
      }
    >
      <FormTextField
        control={control}
        name="name"
        accessibilityLabel={t('shopping-own-name')}
        placeholder={t('shopping-own-name-placeholder')}
        autoFocus
      />
      <FormTextField
        control={control}
        name="quantity"
        label={t('shopping-own-quantity')}
        placeholder={t('shopping-own-quantity-placeholder')}
      />
    </BottomSheet>
  )
}
