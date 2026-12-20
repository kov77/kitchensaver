import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { ProfileForm } from '@/components/organisms/ProfileForm'
import type { ProfileDraft } from '@/components/organisms/profile/types'

type ProfileStepProps = {
  title: string
  initialValues: ProfileDraft
  exitLabel: string
  onNext: (values: { name: string; dateOfBirth: Date }) => void
  onDirtyChange: (isDirty: boolean) => void
  onExit: () => void
}

export function ProfileStep({
  title,
  initialValues,
  exitLabel,
  onNext,
  onDirtyChange,
  onExit,
}: ProfileStepProps) {
  const { t } = useTranslation('onboarding')

  return (
    <>
      <ScreenHeader title={title} subtitle={t('profile-subtitle')} />
      <ProfileForm
        initialValues={initialValues}
        submitLabel={t('next')}
        onDirtyChange={onDirtyChange}
        onSubmit={onNext}
      />
      <Button title={exitLabel} variant="secondary" onPress={onExit} />
    </>
  )
}
