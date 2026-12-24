import type { RequestTiming } from '@/api/types'
import { percentile } from '@/utils/numbers'

import { MAX_TIMING_SAMPLES, TIMING_SUMMARY_EVERY } from './constants'
import { areTimingsEnabled, noteScenarioRequest } from './scenarioTimings'

export type RouteTimingSummary = {
  route: string
  count: number
  failures: number
  p50Ms: number
  p95Ms: number
  tokenP95Ms: number
}

const samples: RequestTiming[] = []

let recordedCount = 0

function isFailure({ status }: RequestTiming) {
  return status === null || status >= 400
}

export function summarizeRequestTimings(
  timings: readonly RequestTiming[],
): RouteTimingSummary[] {
  const routes = new Map<string, RequestTiming[]>()
  for (const timing of timings) {
    const route = `${timing.method} ${timing.schemaPath}`
    routes.set(route, [...(routes.get(route) ?? []), timing])
  }
  return [...routes].map(([route, routeTimings]) => {
    const totals = routeTimings.map(({ totalMs }) => totalMs)
    const tokens = routeTimings.map(({ tokenMs }) => tokenMs)
    return {
      route,
      count: routeTimings.length,
      failures: routeTimings.filter(isFailure).length,
      p50Ms: percentile(totals, 0.5),
      p95Ms: percentile(totals, 0.95),
      tokenP95Ms: percentile(tokens, 0.95),
    }
  })
}

function formatTiming({
  method,
  schemaPath,
  status,
  totalMs,
  tokenMs,
  clientRequestId,
}: RequestTiming) {
  return `[api] ${method} ${schemaPath} ${status ?? 'network error'} ${Math.round(totalMs)}ms token=${Math.round(tokenMs)}ms client=${clientRequestId}`
}

function formatSummary({
  route,
  count,
  failures,
  p50Ms,
  p95Ms,
  tokenP95Ms,
}: RouteTimingSummary) {
  return `[api summary] ${route} n=${count} failed=${failures} p50=${Math.round(p50Ms)}ms p95=${Math.round(p95Ms)}ms token p95=${Math.round(tokenP95Ms)}ms`
}

export function recordRequestTiming(timing: RequestTiming) {
  if (!areTimingsEnabled()) return
  noteScenarioRequest(timing)
  samples.push(timing)
  if (samples.length > MAX_TIMING_SAMPLES) samples.shift()
  recordedCount += 1
  console.info(formatTiming(timing))
  if (recordedCount % TIMING_SUMMARY_EVERY !== 0) return
  for (const summary of summarizeRequestTimings(samples)) {
    console.info(formatSummary(summary))
  }
}
