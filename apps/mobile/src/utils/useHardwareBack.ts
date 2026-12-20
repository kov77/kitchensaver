import { useEffect, useEffectEvent } from 'react'
import { BackHandler } from 'react-native'

export function useHardwareBack(onBack: () => boolean) {
  const handleBack = useEffectEvent(onBack)

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => handleBack(),
    )
    return () => subscription.remove()
  }, [])
}
