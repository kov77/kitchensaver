import { type Href, useRouter } from 'expo-router'

import { useHardwareBack } from '@/utils/useHardwareBack'

type LeaveScreenOptions = {
  isBlocked?: boolean
}

export function useLeaveScreen(
  fallback: Href,
  { isBlocked = false }: LeaveScreenOptions = {},
) {
  const router = useRouter()

  const leave = () => {
    if (router.canGoBack()) {
      router.back()
      return
    }
    router.replace(fallback)
  }

  useHardwareBack(() => {
    if (!isBlocked) leave()
    return true
  })

  return leave
}
