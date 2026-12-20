import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { BackHeader } from '@/components/molecules/BackHeader'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useSession } from '@/core/auth/SessionProvider'
import { useLeaveScreen } from '@/core/useLeaveScreen'

export function AccountScreen() {
  const { t } = useTranslation('people')
  const router = useRouter()
  const { signOut } = useSession()
  const { goBack } = useLeaveScreen('/people')

  return (
    <AppScreen>
      <BackHeader label={t('back')} onBack={goBack} />
      <ScreenHeader title={t('account-title')} />
      <Button
        title={t('my-products')}
        variant="secondary"
        onPress={() => router.push('/my-products')}
      />
      <Button
        title={t('log-out')}
        variant="secondary"
        onPress={() => void signOut()}
      />
    </AppScreen>
  )
}
