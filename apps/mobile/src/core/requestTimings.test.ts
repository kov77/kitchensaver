import type { RequestTiming } from '@/api/types'

import { TIMING_SUMMARY_EVERY } from './constants'
import { recordRequestTiming, summarizeRequestTimings } from './requestTimings'

function timing(changes: Partial<RequestTiming>): RequestTiming {
  return {
    method: 'GET',
    schemaPath: '/api/v1/plans/{id}',
    status: 200,
    totalMs: 100,
    tokenMs: 2,
    clientRequestId: 'client-request-1',
    ...changes,
  }
}

describe('summarizeRequestTimings', () => {
  it('groups by method and route template and counts failures', () => {
    const summaries = summarizeRequestTimings([
      timing({ totalMs: 100 }),
      timing({ totalMs: 300, status: 409 }),
      timing({ totalMs: 200, status: null }),
      timing({ method: 'PATCH', totalMs: 50 }),
    ])

    expect(summaries).toEqual([
      {
        route: 'GET /api/v1/plans/{id}',
        count: 3,
        failures: 2,
        p50Ms: 200,
        p95Ms: 300,
        tokenP95Ms: 2,
      },
      {
        route: 'PATCH /api/v1/plans/{id}',
        count: 1,
        failures: 0,
        p50Ms: 50,
        p95Ms: 50,
        tokenP95Ms: 2,
      },
    ])
  })

  it('gives nothing for no requests', () => {
    expect(summarizeRequestTimings([])).toEqual([])
  })
})

describe('recordRequestTiming', () => {
  it('logs the summary every few requests, also after the oldest samples are dropped', () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => {})
    const requests = 520

    for (let index = 0; index < requests; index += 1) {
      recordRequestTiming(timing({}))
    }

    const summaries = info.mock.calls.filter(([line]) =>
      String(line).startsWith('[api summary]'),
    )
    expect(summaries).toHaveLength(requests / TIMING_SUMMARY_EVERY)
    info.mockRestore()
  })
})
