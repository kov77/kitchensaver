import type { RequestTiming } from '@/api/types'
import { percentile } from '@/utils/numbers'

import {
  MAX_TIMING_SAMPLES,
  SCENARIO_SUMMARY_EVERY,
  SCENARIO_TIMEOUT_MS,
} from './constants'
import type { ScenarioName } from './types'

type ScenarioEntry = 'cold' | 'warm'

type RunningScenario = {
  scenario: ScenarioName
  startedAt: number
  requests: number
  failures: number
  tokenMs: number
  lastResponseAt: number | null
}

export type ScenarioTiming = {
  scenario: ScenarioName
  entry: ScenarioEntry
  totalMs: number
  renderMs: number
  requests: number
  failures: number
  tokenMs: number
}

export type ScenarioTimingSummary = {
  scenario: ScenarioName
  entry: ScenarioEntry
  count: number
  failed: number
  p50Ms: number
  p95Ms: number
  renderP95Ms: number
  requestsP50: number
  requestsMax: number
}

const BUILD = __DEV__ ? 'dev' : 'release'

let running: RunningScenario | null = null

const finishedScenarios = new Set<ScenarioName>()

const samples: ScenarioTiming[] = []

let finishedCount = 0

let areReleaseTimingsOn = false

export function turnOnReleaseTimings() {
  areReleaseTimingsOn = true
}

export function areTimingsEnabled() {
  return __DEV__ || areReleaseTimingsOn
}

export function startScenario(scenario: ScenarioName) {
  if (!areTimingsEnabled()) return
  running = {
    scenario,
    startedAt: performance.now(),
    requests: 0,
    failures: 0,
    tokenMs: 0,
    lastResponseAt: null,
  }
}

export function noteScenarioRequest({ status, tokenMs }: RequestTiming) {
  const respondedAt = performance.now()
  const isFailure = status === null || status >= 400
  if (!running) return
  running = {
    ...running,
    requests: running.requests + 1,
    failures: running.failures + (isFailure ? 1 : 0),
    tokenMs: running.tokenMs + tokenMs,
    lastResponseAt: respondedAt,
  }
}

export function summarizeScenarioTimings(
  timings: readonly ScenarioTiming[],
): ScenarioTimingSummary[] {
  const groups = Object.groupBy(
    timings,
    ({ scenario, entry }) => `${scenario} ${entry}`,
  )
  return Object.values(groups).flatMap((group) => {
    const [first] = group ?? []
    if (!group || !first) return []
    const totals = group.map(({ totalMs }) => totalMs)
    const requests = group.map((timing) => timing.requests)
    return [
      {
        scenario: first.scenario,
        entry: first.entry,
        count: group.length,
        failed: group.filter(({ failures }) => failures > 0).length,
        p50Ms: percentile(totals, 0.5),
        p95Ms: percentile(totals, 0.95),
        renderP95Ms: percentile(
          group.map(({ renderMs }) => renderMs),
          0.95,
        ),
        requestsP50: percentile(requests, 0.5),
        requestsMax: Math.max(...requests),
      },
    ]
  })
}

function formatTiming({
  scenario,
  entry,
  totalMs,
  renderMs,
  requests,
  failures,
  tokenMs,
}: ScenarioTiming) {
  return `[scenario] ${scenario} ${entry} ${BUILD} ${Math.round(totalMs)}ms render=${Math.round(renderMs)}ms requests=${requests} failed=${failures} token=${Math.round(tokenMs)}ms`
}

function formatSummary({
  scenario,
  entry,
  count,
  failed,
  p50Ms,
  p95Ms,
  renderP95Ms,
  requestsP50,
  requestsMax,
}: ScenarioTimingSummary) {
  return `[scenario summary] ${scenario} ${entry} ${BUILD} n=${count} failed=${failed} p50=${Math.round(p50Ms)}ms p95=${Math.round(p95Ms)}ms render p95=${Math.round(renderP95Ms)}ms requests p50=${requestsP50} max=${requestsMax}`
}

export function finishScenario(scenario: ScenarioName) {
  const started = running
  if (started?.scenario !== scenario) return
  running = null
  const finishedAt = performance.now()
  const totalMs = finishedAt - started.startedAt
  if (totalMs > SCENARIO_TIMEOUT_MS) return
  const timing: ScenarioTiming = {
    scenario,
    entry: finishedScenarios.has(scenario) ? 'warm' : 'cold',
    totalMs,
    renderMs: finishedAt - (started.lastResponseAt ?? started.startedAt),
    requests: started.requests,
    failures: started.failures,
    tokenMs: started.tokenMs,
  }
  finishedScenarios.add(scenario)
  samples.push(timing)
  if (samples.length > MAX_TIMING_SAMPLES) samples.shift()
  finishedCount += 1
  console.info(formatTiming(timing))
  if (finishedCount % SCENARIO_SUMMARY_EVERY !== 0) return
  for (const summary of summarizeScenarioTimings(samples)) {
    console.info(formatSummary(summary))
  }
}
