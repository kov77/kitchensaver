import { useTranslation } from 'react-i18next'

import { useLeave } from '@/core/useLeave'

import { PersonSetupFlow } from './PersonSetupFlow'

export function AddPersonScreen() {
  const { t } = useTranslation('onboarding')
  const leave = useLeave('/people')

  return (
    <PersonSetupFlow
      title={t('add-person-title')}
      exitLabel={t('cancel')}
      onExit={leave}
      onBackFromStart={leave}
      onCreated={leave}
    />
  )
}
