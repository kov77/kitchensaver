import { useEffect, useReducer } from 'react'

import { MAX_TIMER_DELAY_MS } from '@/core/constants'

export function useRerenderAt(moment: number | undefined) {
  const [tick, rerender] = useReducer((count: number) => count + 1, 0)

  useEffect(() => {
    if (moment === undefined) return
    const delay = Math.min(Math.max(moment - Date.now(), 0), MAX_TIMER_DELAY_MS)
    const timer = setTimeout(rerender, delay)
    return () => clearTimeout(timer)
  }, [moment, tick])
}
