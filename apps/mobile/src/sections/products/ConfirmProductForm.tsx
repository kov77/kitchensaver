import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { FormCheckbox } from '@/components/molecules/FormCheckbox'
import { FormMessage } from '@/components/molecules/FormMessage'
import { FormTextField } from '@/components/molecules/FormTextField'

import type { AllergenCode } from '@/core/types'

import { DeclarationGroup } from './DeclarationGroup'
import { styles } from './ConfirmProductForm.styles'
import { confirmProductSchema, type ConfirmProductValues } from './schemas'
import type { DeclarationGroupName } from './types'
import { toggleDeclaration } from './utils'

type ConfirmProductFormProps = {
  defaultValues: ConfirmProductValues
  isSubmitting: boolean
  errorMessage: string | null
  onSubmit: (values: ConfirmProductValues) => void
}

export function ConfirmProductForm({
  defaultValues,
  isSubmitting,
  errorMessage,
  onSubmit,
}: ConfirmProductFormProps) {
  const { t } = useTranslation('products')
  const { control, handleSubmit, setValue } = useForm<ConfirmProductValues>({
    resolver: zodResolver(confirmProductSchema),
    defaultValues,
  })
  const contains = useWatch({ control, name: 'contains' })
  const mayContain = useWatch({ control, name: 'mayContain' })

  const toggle = (code: AllergenCode, group: DeclarationGroupName) => {
    const next = toggleDeclaration({ contains, mayContain }, code, group)
    setValue('contains', next.contains)
    setValue('mayContain', next.mayContain)
  }

  return (
    <View style={styles.form}>
      <FormTextField
        control={control}
        name="productName"
        label={t('product-name-label')}
        autoCapitalize="sentences"
      />
      <FormTextField
        control={control}
        name="barcode"
        label={t('barcode-label')}
        keyboardType="number-pad"
      />
      <FormTextField
        control={control}
        name="ingredientsText"
        label={t('ingredients-label')}
        multiline
        autoCapitalize="none"
      />
      <DeclarationGroup
        label={t('contains-label')}
        selected={contains}
        onToggle={(code) => toggle(code, 'contains')}
      />
      <DeclarationGroup
        label={t('may-contain-label')}
        selected={mayContain}
        onToggle={(code) => toggle(code, 'mayContain')}
      />
      <FormCheckbox
        control={control}
        name="isLabelRead"
        label={t('label-read')}
      />
      {errorMessage ? <FormMessage message={errorMessage} /> : null}
      <Button
        title={t('save')}
        isLoading={isSubmitting}
        onPress={() => void handleSubmit(onSubmit)()}
      />
    </View>
  )
}
