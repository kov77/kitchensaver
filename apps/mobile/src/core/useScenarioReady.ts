import { useEffect, useEffectEvent } from 'react'

import { finishScenario } from './scenarioTimings'
import type { ScenarioName } from './types'

export function useScenarioReady(
  isReady: boolean,
  scenarios: readonly ScenarioName[],
) {
  const finish = useEffectEvent(() => {
    for (const scenario of scenarios) finishScenario(scenario)
  })

  useEffect(() => {
    if (!isReady) return
    const frame = requestAnimationFrame(() => finish())
    return () => cancelAnimationFrame(frame)
  }, [isReady])
}
