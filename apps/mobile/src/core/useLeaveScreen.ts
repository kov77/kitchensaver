import { type Href, useRouter } from 'expo-router'

import { useHardwareBack } from '@/utils/useHardwareBack'

type LeaveScreenOptions = {
  isBlocked?: boolean
  stepBack?: () => boolean
}

export function useLeaveScreen(
  fallback: Href,
  { isBlocked = false, stepBack }: LeaveScreenOptions = {},
) {
  const router = useRouter()

  const leave = () => {
    if (router.canGoBack()) {
      router.back()
      return
    }
    router.replace(fallback)
  }

  const goBack = () => {
    if (isBlocked) return
    if (stepBack?.()) return
    leave()
  }

  useHardwareBack(() => {
    goBack()
    return true
  })

  return { goBack, leave }
}
