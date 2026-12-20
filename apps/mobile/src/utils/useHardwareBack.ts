import { useEffect, useRef } from 'react'
import { BackHandler } from 'react-native'

export function useHardwareBack(onBack: () => boolean) {
  const latestOnBack = useRef(onBack)

  useEffect(() => {
    latestOnBack.current = onBack
  })

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () =>
      latestOnBack.current(),
    )
    return () => subscription.remove()
  }, [])
}
