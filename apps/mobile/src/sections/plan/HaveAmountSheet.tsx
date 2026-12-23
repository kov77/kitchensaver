import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { FormMessage } from '@/components/molecules/FormMessage'
import { FormTextField } from '@/components/molecules/FormTextField'
import { parseDecimal } from '@/utils/numbers'

import { haveAmountSchema, type HaveAmountValues } from './schemas'

type HaveAmountSheetProps = {
  title: string
  neededText: string
  initialGrams: string
  isSaving: boolean
  errorMessage: string | null
  onSave: (haveG: number) => void
  onBack: () => void
}

export function HaveAmountSheet({
  title,
  neededText,
  initialGrams,
  isSaving,
  errorMessage,
  onSave,
  onBack,
}: HaveAmountSheetProps) {
  const { t } = useTranslation('plan')
  const { control, handleSubmit } = useForm<HaveAmountValues>({
    resolver: zodResolver(haveAmountSchema),
    defaultValues: { grams: initialGrams },
  })

  const save = handleSubmit(({ grams }) => {
    const haveG = parseDecimal(grams)
    if (haveG !== null) onSave(haveG)
  })

  return (
    <BottomSheet
      title={title}
      closeLabel={t('shopping-have-back')}
      isBusy={isSaving}
      onClose={onBack}
      footer={
        <>
          {errorMessage ? <FormMessage message={errorMessage} /> : null}
          <Button
            title={t('shopping-have-save')}
            isLoading={isSaving}
            onPress={() => void save()}
          />
          <Button
            title={t('shopping-have-back')}
            variant="secondary"
            isDisabled={isSaving}
            onPress={onBack}
          />
        </>
      }
    >
      <FormTextField
        control={control}
        name="grams"
        label={t('shopping-have-label')}
        hint={t('shopping-have-hint', { amount: neededText })}
        keyboardType="decimal-pad"
        accessory={
          <Text variant="body" color="textMuted">
            {t('shopping-have-unit')}
          </Text>
        }
        selectTextOnFocus
        autoFocus
      />
    </BottomSheet>
  )
}
