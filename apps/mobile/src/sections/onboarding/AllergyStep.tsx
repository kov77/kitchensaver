import { useTranslation } from 'react-i18next'

import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AllergyAnswerForm } from '@/components/organisms/AllergyAnswerForm'
import type { AllergyAnswerValues } from '@/components/organisms/allergy/schemas'

type AllergyStepProps = {
  initialValues: AllergyAnswerValues
  errorMessage: string | null
  isSubmitting: boolean
  onChange: (values: AllergyAnswerValues) => void
  onBack: () => void
  onSubmit: (values: AllergyAnswerValues) => void
}

export function AllergyStep({
  initialValues,
  errorMessage,
  isSubmitting,
  onChange,
  onBack,
  onSubmit,
}: AllergyStepProps) {
  const { t } = useTranslation('onboarding')

  return (
    <>
      <ScreenHeader
        title={t('allergy-title')}
        back={{ label: t('back'), onPress: onBack, isDisabled: isSubmitting }}
      />
      <AllergyAnswerForm
        initialValues={initialValues}
        submitLabel={t('finish')}
        isSubmitting={isSubmitting}
        errorMessage={errorMessage}
        onChange={onChange}
        onSubmit={onSubmit}
      />
    </>
  )
}
