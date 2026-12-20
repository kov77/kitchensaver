import type { Href } from 'expo-router'

import { useHardwareBack } from '@/utils/useHardwareBack'

import { useLeave } from './useLeave'

type LeaveScreenOptions = {
  isBlocked?: boolean
  stepBack?: () => boolean
}

export function useLeaveScreen(
  fallback: Href,
  { isBlocked = false, stepBack }: LeaveScreenOptions = {},
) {
  const leave = useLeave(fallback)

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
