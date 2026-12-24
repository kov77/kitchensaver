import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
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
      <ScreenHeader
        title={t('account-title')}
        back={{ label: t('back'), onPress: goBack }}
      />
      <Button
        title={t('saved-labels')}
        variant="secondary"
        onPress={() => router.push('/saved-labels')}
      />
      <Button
        title={t('log-out')}
        variant="secondary"
        onPress={() => void signOut()}
      />
    </AppScreen>
  )
}
