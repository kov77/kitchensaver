import { useEffect } from 'react'
import { AppState } from 'react-native'

export function useRefetchOnForeground(refetch: () => unknown) {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch()
    })
    return () => subscription.remove()
  }, [refetch])
}
